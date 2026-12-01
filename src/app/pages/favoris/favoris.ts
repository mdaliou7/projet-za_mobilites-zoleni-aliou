import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { map, of, switchMap } from 'rxjs';
import { LineBadge } from '../../components/line-badge/line-badge';
import { FavoriLieu, FavoriTrajet } from '../../models/favoris.models';
import { monitoringRefOf, toDepartures, upcoming, waitLabel } from '../../models/horaires.models';
import { formatDuration, formatNavitiaTime } from '../../models/itineraire.models';
import { placeTypeLabel } from '../../models/lieux.models';
import { FavorisStore } from '../../services/favoris-store';
import { HorairesApi } from '../../services/horaires-api';
import { ItineraireApi } from '../../services/itineraire-api';

/** Nombre maximal d'éléments actualisés automatiquement à l'ouverture, pour ménager le quota PRIM. */
const MAX_AUTO_REFRESH = 5;

export interface EtatDirect {
  statut: 'loading' | 'ok' | 'vide' | 'error';
  resume: string;
  badge?: { label: string; color?: string; textColor?: string };
}

/**
 * Page des favoris : lieux, arrêts (`stop_area`) et trajets enregistrés dans `localStorage`.
 * Les arrêts et trajets peuvent être actualisés en direct via les API PRIM (`HorairesApi` et `ItineraireApi`).
 */
@Component({
  imports: [RouterLink, LineBadge],
  selector: 'app-favoris',
  styleUrl: './favoris.scss',
  templateUrl: './favoris.html',
})
export class Favoris {
  protected readonly favoris = inject(FavorisStore);
  private readonly horairesApi = inject(HorairesApi);
  private readonly itineraireApi = inject(ItineraireApi);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly typeLabel = placeTypeLabel;
  /** État en direct de chaque arrêt ou trajet, indexé par son identifiant. */
  protected readonly directs = signal<Record<string, EtatDirect>>({});

  /** Vrai s'il existe au moins un arrêt ou un trajet actualisable via l'API. */
  protected readonly hasLiveItems = computed(
    () =>
      this.favoris.trajets().length > 0 ||
      this.favoris.lieux().some((lieu) => lieu.embedded_type === 'stop_area'),
  );

  constructor() {
    this.actualiserTout(MAX_AUTO_REFRESH);
  }

  protected estArret(lieu: FavoriLieu): boolean {
    return lieu.embedded_type === 'stop_area' && monitoringRefOf(lieu.id) !== null;
  }

  protected etatDe(id: string): EtatDirect | undefined {
    return this.directs()[id];
  }

  /** Actualise les arrêts et trajets enregistrés via l'API PRIM (dans la limite demandée). */
  protected actualiserTout(limite = Infinity): void {
    let restants = limite;
    for (const lieu of this.favoris.lieux()) {
      if (restants <= 0) {
        break;
      }
      if (this.estArret(lieu)) {
        this.actualiserArret(lieu);
        restants--;
      }
    }
    for (const trajet of this.favoris.trajets()) {
      if (restants <= 0) {
        break;
      }
      this.actualiserTrajet(trajet);
      restants--;
    }
  }

  /**
   * Demande le prochain passage en temps réel (SIRI) pour un arrêt favori.
   * Si le temps réel SIRI ne renvoie aucun passage sur cet arrêt, bascule sur les horaires prévus (Navitia).
   */
  protected actualiserArret(lieu: FavoriLieu): void {
    const ref = monitoringRefOf(lieu.id);
    if (!ref) {
      return;
    }
    this.setEtat(lieu.id, { statut: 'loading', resume: 'Chargement du prochain passage…' });
    this.horairesApi
      .getNextDepartures(ref)
      .pipe(
        switchMap((response) => {
          const now = Date.now();
          const premier = upcoming(toDepartures(response), now)[0];
          if (premier) {
            const attente = waitLabel(premier.expectedAt, now);
            const destination = premier.destination ? `vers ${premier.destination}` : 'Prochain passage';
            return of<EtatDirect>({ statut: 'ok', resume: `Temps réel — ${destination} : ${attente}` });
          }
          return this.horairesApi.getScheduledDepartures(lieu.id, 1).pipe(
            map((scheduled): EtatDirect => {
              const depart = scheduled.departures?.[0];
              const heure = formatNavitiaTime(depart?.stop_date_time?.departure_date_time);
              if (!depart || !heure) {
                return { statut: 'vide', resume: 'Aucun passage trouvé pour le moment.' };
              }
              const info = depart.display_informations;
              const ligne = info?.code ?? info?.label;
              const direction = info?.direction ? `vers ${info.direction}` : 'Prochain départ';
              return {
                statut: 'ok',
                resume: `Horaire prévu — ${direction} à ${heure}`,
                badge: ligne ? { label: ligne, color: info?.color, textColor: info?.text_color } : undefined,
              };
            }),
          );
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (etat) => this.setEtat(lieu.id, etat),
        error: (error: unknown) => {
          const message = error instanceof Error ? error.message : 'Impossible de charger les passages.';
          this.setEtat(lieu.id, { statut: 'error', resume: message });
        },
      });
  }

  /** Demande le prochain départ disponible pour un trajet favori. */
  protected actualiserTrajet(trajet: FavoriTrajet): void {
    this.setEtat(trajet.id, { statut: 'loading', resume: 'Calcul du prochain départ…' });
    this.itineraireApi
      .getJourneys(trajet.from, trajet.to, { count: 1 })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (response) => {
          const premier = response.journeys?.[0];
          if (!premier) {
            this.setEtat(trajet.id, { statut: 'vide', resume: 'Aucun trajet trouvé pour le moment.' });
            return;
          }
          const duree = formatDuration(premier.duration);
          const depart = formatNavitiaTime(premier.departure_date_time);
          const arrivee = formatNavitiaTime(premier.arrival_date_time);
          this.setEtat(trajet.id, {
            statut: 'ok',
            resume: `Prochain trajet : ${duree} (${depart} → ${arrivee})`,
          });
        },
        error: (error: unknown) => {
          const message = error instanceof Error ? error.message : 'Impossible de calculer le trajet.';
          this.setEtat(trajet.id, { statut: 'error', resume: message });
        },
      });
  }

  protected retirerLieu(id: string): void {
    this.favoris.retirerLieu(id);
    this.effacerEtat(id);
  }

  protected retirerTrajet(id: string): void {
    this.favoris.retirerTrajet(id);
    this.effacerEtat(id);
  }

  private setEtat(id: string, etat: EtatDirect): void {
    this.directs.update((courant) => ({ ...courant, [id]: etat }));
  }

  private effacerEtat(id: string): void {
    this.directs.update((courant) => {
      const copie = { ...courant };
      delete copie[id];
      return copie;
    });
  }
}
