import { Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import {
  EMPTY,
  Observable,
  Subject,
  catchError,
  distinctUntilChanged,
  fromEvent,
  map,
  merge,
  of,
  startWith,
  switchMap,
  takeWhile,
  tap,
  timer,
} from 'rxjs';
import { LieuxRecherche } from '../../components/lieux-recherche/lieux-recherche';
import { LineBadge } from '../../components/line-badge/line-badge';
import {
  Departure,
  DepartureGroup,
  delayMinutes,
  formatParisTime,
  groupDepartures,
  monitoringRefOf,
  navitiaLineId,
  shortLineRef,
  toDepartures,
  upcoming,
  waitLabel,
} from '../../models/horaires.models';
import { Line, indexLines } from '../../models/lignes.models';
import { Place } from '../../models/lieux.models';
import { FavorisStore } from '../../services/favoris-store';
import { HorairesApi } from '../../services/horaires-api';
import { LignesApi } from '../../services/lignes-api';

/** Intervalle entre deux actualisations automatiques. Une requête à chaque fois : le quota est de 1 000 par jour. */
export const REFRESH_MS = 30_000;
/** Durée de l'actualisation automatique : ensuite elle se met en pause, pour qu'un onglet oublié ne vide pas le quota. */
export const AUTO_REFRESH_WINDOW_MS = 10 * 60_000;
/** Les « dans X min » se recalculent à ce rythme, sans nouvelle requête. */
const CLOCK_MS = 15_000;

type Status = 'idle' | 'loading' | 'ready' | 'error';
type Outcome = { departures: Departure[] } | { error: unknown };

/**
 * Déclencheurs d'actualisation : un tout de suite, puis un toutes les 30 s tant que l'onglet est visible (rien
 * n'est demandé quand il est caché ; au retour, une actualisation immédiate). Au bout de 10 minutes : « pause ».
 */
function refreshEvents(): Observable<'tick' | 'pause'> {
  const visible$ = fromEvent(document, 'visibilitychange').pipe(
    map(() => !document.hidden),
    startWith(!document.hidden),
    distinctUntilChanged(),
  );
  const ticks$ = visible$.pipe(
    switchMap((visible) => (visible ? timer(0, REFRESH_MS) : EMPTY)),
    map(() => 'tick' as const),
  );
  const pause$ = timer(AUTO_REFRESH_WINDOW_MS).pipe(map(() => 'pause' as const));
  // `inclusive` : on émet « pause » puis on termine.
  return merge(ticks$, pause$).pipe(takeWhile((event) => event !== 'pause', true));
}

/**
 * Prochains passages à un arrêt, en temps réel. L'arrêt est dans l'URL (`/horaires/stop_area:IDFM:68963?label=…`) :
 * le choisir met l'URL à jour, et c'est l'URL qui déclenche le chargement et l'actualisation automatique.
 */
@Component({
  imports: [LieuxRecherche, LineBadge],
  selector: 'app-horaires',
  styleUrl: './horaires.scss',
  templateUrl: './horaires.html',
})
export class Horaires {
  // Paramètres de l'URL, liés par `withComponentInputBinding()`.
  readonly stopAreaId = input<string>();
  readonly label = input<string>();

  private readonly horairesApi = inject(HorairesApi);
  private readonly lignesApi = inject(LignesApi);
  private readonly favoris = inject(FavorisStore);
  private readonly router = inject(Router);
  /** Chaque émission (re)lance l'actualisation : choix d'un arrêt, bouton « Actualiser », « Reprendre ». */
  private readonly sessions = new Subject<{ ref: string }>();
  /** Arrêt dont on veut le nom et la couleur des lignes. */
  private readonly lineRequests = new Subject<string>();

  protected readonly stopTypes = ['stop_area'] as const;
  protected readonly status = signal<Status>('idle');
  protected readonly errorMessage = signal('');
  protected readonly departures = signal<Departure[]>([]);
  protected readonly lines = signal<ReadonlyMap<string, Line>>(new Map());
  protected readonly updatedAt = signal<number | null>(null);
  protected readonly paused = signal(false);
  /** Mode choisi pour filtrer (`Métro`, `RER`…) ; `null` = tous. */
  protected readonly modeFilter = signal<string | null>(null);
  private readonly now = signal(Date.now());

  protected readonly refreshSeconds = REFRESH_MS / 1000;
  protected readonly refreshMinutes = AUTO_REFRESH_WINDOW_MS / 60_000;

  /** Le lieu à afficher dans le champ de recherche quand l'arrêt vient de l'URL. */
  protected readonly selectedStop = computed<Place | null>(() => {
    const id = this.stopAreaId();
    return id ? { id, name: this.label() || id, embedded_type: 'stop_area' } : null;
  });
  protected readonly stopName = computed(() => this.selectedStop()?.name ?? '');
  protected readonly isFavori = computed(() => {
    const stop = this.selectedStop();
    return stop ? this.favoris.estLieuFavori(stop.id) : false;
  });

  private readonly allGroups = computed<DepartureGroup[]>(() =>
    groupDepartures(upcoming(this.departures(), this.now())),
  );
  /** Modes présents (`Métro`, `RER`…), pour les filtres. Vide tant que les lignes ne sont pas connues. */
  protected readonly modes = computed(() => {
    const names = this.allGroups().map((group) => this.lineOf(group)?.commercial_mode?.name);
    return [...new Set(names.filter((name): name is string => !!name))].sort();
  });
  protected readonly groups = computed(() => {
    const mode = this.modeFilter();
    return mode ? this.allGroups().filter((g) => this.lineOf(g)?.commercial_mode?.name === mode) : this.allGroups();
  });

  constructor() {
    effect(() => {
      const id = this.stopAreaId();
      untracked(() => this.onStopChanged(id));
    });

    // Les « dans X min » avancent d'eux-mêmes, entre deux requêtes.
    timer(CLOCK_MS, CLOCK_MS)
      .pipe(takeUntilDestroyed())
      .subscribe(() => this.now.set(Date.now()));

    // Le nom et la couleur des lignes sont facultatifs : sans eux, on affiche l'identifiant de la ligne en gris.
    // `switchMap` : la réponse tardive d'un ancien arrêt ne remplace pas celle du nouvel arrêt.
    this.lineRequests
      .pipe(
        switchMap((stopAreaId) =>
          this.lignesApi.getLinesOfStopArea(stopAreaId).pipe(catchError(() => of({ lines: [] }))),
        ),
        takeUntilDestroyed(),
      )
      .subscribe((response) => this.lines.set(indexLines(response.lines ?? [])));

    this.sessions
      .pipe(
        tap(() => this.paused.set(false)),
        // Une nouvelle session annule la précédente (autre arrêt, ou « Actualiser »).
        switchMap(({ ref }) =>
          refreshEvents().pipe(
            switchMap((event) => {
              if (event === 'pause') {
                this.paused.set(true);
                return EMPTY;
              }
              return this.load(ref);
            }),
          ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe((outcome) => this.show(outcome));
  }

  protected onPlaceSelected(place: Place): void {
    void this.router.navigate(['/horaires', place.id], { queryParams: { label: place.name } });
  }

  /** « Actualiser » et « Reprendre » : relance tout de suite, et pour 10 minutes d'actualisation automatique. */
  protected refresh(): void {
    const ref = monitoringRefOf(this.stopAreaId() ?? '');
    if (ref) {
      this.sessions.next({ ref });
    }
  }

  protected setMode(mode: string | null): void {
    this.modeFilter.set(mode);
  }

  /** Ajoute l'arrêt affiché (`stop_area`) aux favoris, ou l'en retire s'il y est déjà. */
  protected toggleFavori(): void {
    const stop = this.selectedStop();
    if (stop) {
      this.favoris.basculerLieu(stop);
    }
  }

  // --- Aides pour le gabarit ---

  protected lineOf(group: DepartureGroup): Line | undefined {
    const id = navitiaLineId(group.lineRef);
    return id ? this.lines().get(id) : undefined;
  }

  protected lineLabel(group: DepartureGroup): string {
    const line = this.lineOf(group);
    return line?.code ?? line?.name ?? shortLineRef(group.lineRef);
  }

  protected wait(departure: Departure): string {
    return waitLabel(departure.expectedAt, this.now());
  }

  /** Heure de passage en heure de Paris, affichée sous le « dans X min ». */
  protected clock(departure: Departure): string {
    return formatParisTime(departure.expectedAt);
  }

  protected delay(departure: Departure): number {
    return delayMinutes(departure);
  }

  protected updatedTime(): string {
    const at = this.updatedAt();
    return at === null ? '' : formatParisTime(at);
  }

  // --- Chargement ---

  private onStopChanged(id: string | undefined): void {
    this.modeFilter.set(null);
    this.departures.set([]);
    this.lines.set(new Map());
    this.updatedAt.set(null);
    this.errorMessage.set('');
    if (!id) {
      this.status.set('idle');
      return;
    }
    const ref = monitoringRefOf(id);
    if (!ref) {
      this.status.set('error');
      this.errorMessage.set('Ce lieu n’est pas un arrêt : choisis une gare, une station ou un arrêt de bus.');
      return;
    }
    this.status.set('loading');
    this.lineRequests.next(id);
    this.sessions.next({ ref });
  }

  private load(ref: string): Observable<Outcome> {
    return this.horairesApi.getNextDepartures(ref).pipe(
      map((response): Outcome => ({ departures: toDepartures(response) })),
      catchError((error: unknown) => of<Outcome>({ error })),
    );
  }

  private show(outcome: Outcome): void {
    this.now.set(Date.now());
    if ('error' in outcome) {
      this.errorMessage.set(
        outcome.error instanceof Error ? outcome.error.message : 'Impossible de charger les passages.',
      );
      // Si des passages sont déjà affichés, on les garde : une actualisation ratée ne doit pas vider l'écran.
      this.status.set(this.departures().length > 0 ? 'ready' : 'error');
      return;
    }
    this.errorMessage.set('');
    this.departures.set(outcome.departures);
    this.updatedAt.set(Date.now());
    this.status.set('ready');
  }
}
