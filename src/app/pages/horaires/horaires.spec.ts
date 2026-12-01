import { TestBed } from '@angular/core/testing';
import { Router, provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { Observable, of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { EMPTY_RESPONSE, MEAUX_RESPONSE, NOW } from '../../models/horaires.fixtures';
import { StopMonitoringResponse } from '../../models/horaires.models';
import { LinesResponse } from '../../models/lignes.models';
import { PrimApiError } from '../../models/prim.models';
import { HorairesApi } from '../../services/horaires-api';
import { LieuxApi } from '../../services/lieux-api';
import { LignesApi } from '../../services/lignes-api';
import { AUTO_REFRESH_WINDOW_MS, Horaires, REFRESH_MS } from './horaires';

const MEAUX_URL = '/horaires/stop_area:IDFM:68963?label=Meaux%20(Meaux)';

const LINES: LinesResponse = {
  lines: [
    { id: 'line:IDFM:C00914', code: 'P', name: 'Ligne P', color: 'F58F53', text_color: '000000', commercial_mode: { name: 'Train Transilien' } },
    { id: 'line:IDFM:C00941', code: '9', name: 'Bus 9', color: '5291CE', text_color: 'FFFFFF', commercial_mode: { name: 'Bus' } },
  ],
};

describe('Horaires', () => {
  let hidden = false;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
    hidden = false;
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden });
  });

  afterEach(() => {
    vi.useRealTimers();
    delete (document as { hidden?: boolean }).hidden;
  });

  /** Simule l'onglet qui passe au second plan (ou revient au premier plan). */
  function setHidden(value: boolean) {
    hidden = value;
    document.dispatchEvent(new Event('visibilitychange'));
  }

  async function setup(
    options: {
      next?: () => Observable<StopMonitoringResponse>;
      lines?: () => Observable<LinesResponse>;
      url?: string;
    } = {},
  ) {
    const getNextDepartures = vi.fn<HorairesApi['getNextDepartures']>(options.next ?? (() => of(MEAUX_RESPONSE)));
    const getLinesOfStopArea = vi.fn<LignesApi['getLinesOfStopArea']>(options.lines ?? (() => of(LINES)));
    TestBed.configureTestingModule({
      providers: [
        provideRouter(
          [
            { path: 'horaires', component: Horaires },
            { path: 'horaires/:stopAreaId', component: Horaires },
          ],
          withComponentInputBinding(),
        ),
        { provide: HorairesApi, useValue: { getNextDepartures } },
        { provide: LignesApi, useValue: { getLinesOfStopArea } },
        { provide: LieuxApi, useValue: { searchPlaces: () => of({ places: [] }) } },
      ],
    });
    const harness = await RouterTestingHarness.create();
    const component = await harness.navigateByUrl(options.url ?? MEAUX_URL, Horaires);
    const root = harness.routeNativeElement as HTMLElement;
    const t = {
      harness,
      component,
      root,
      getNextDepartures,
      getLinesOfStopArea,
      router: TestBed.inject(Router),
      /** Fait avancer le temps (les minuteries sont simulées) puis rafraîchit l'écran. */
      advance(ms: number) {
        vi.advanceTimersByTime(ms);
        harness.detectChanges();
      },
      text: (selector: string) => root.querySelector(selector)?.textContent?.replace(/\s+/g, ' ').trim() ?? '',
      groups: () => [...root.querySelectorAll('.group')],
      button: (label: string) =>
        [...root.querySelectorAll('button')].find((b) => b.textContent?.trim() === label) as HTMLButtonElement | undefined,
    };
    t.advance(1); // la première actualisation part « tout de suite » (minuterie à 0 ms)
    return t;
  }

  it('ne demande rien tant qu’aucun arrêt n’est choisi', async () => {
    const t = await setup({ url: '/horaires' });

    expect(t.getNextDepartures).not.toHaveBeenCalled();
    expect(t.getLinesOfStopArea).not.toHaveBeenCalled();
    expect(t.root.querySelector('app-lieux-recherche input')).toBeTruthy();
    expect(t.groups().length).toBe(0);
  });

  describe('chargement', () => {
    it("demande les passages de l'arrêt de l'URL et affiche une carte par ligne et par sens, du plus proche au plus lointain", async () => {
      const t = await setup();

      expect(t.getNextDepartures).toHaveBeenCalledTimes(1);
      expect(t.getNextDepartures).toHaveBeenCalledWith('STIF:StopArea:SP:68963:');
      expect(t.getLinesOfStopArea).toHaveBeenCalledWith('stop_area:IDFM:68963');
      expect(t.text('.toolbar h2')).toBe('Meaux (Meaux)');

      const groupes = t.groups();
      expect(groupes.length).toBe(2);
      // Ligne P (11:00 UTC, dans 18 min) avant le bus 9 (11:32 UTC, dans 50 min). Le passage déjà passé est écarté.
      expect(groupes[0].querySelector('app-line-badge')?.textContent?.trim()).toBe('P');
      expect(groupes[0].textContent).toContain("vers Gare de Val d'Eu");
      expect(groupes[0].textContent).toContain('Train Transilien');
      expect(groupes[1].querySelector('app-line-badge')?.textContent?.trim()).toBe('9');
      expect(groupes[1].textContent).toContain('vers Gare de La Ferté');
    });

    it('affiche le temps d’attente et l’heure de passage en heure de Paris', async () => {
      const t = await setup();

      const temps = [...t.groups()[0].querySelectorAll('.time')].map((el) => el.textContent?.replace(/\s+/g, ' ').trim());
      // 11:00, 11:20 et 11:40 UTC = 12:00, 12:20 et 12:40 à Paris ; il est 10:42 UTC. L'attente et l'heure sont
      // empilées à l'écran (deux lignes), donc sans espace entre elles dans le texte.
      expect(temps).toEqual(['18 min12:00', '38 min12:20', '58 min12:40']);
    });

    it("n'affiche l'heure de passage qu'une fois quand l'attente dépasse une heure", async () => {
      const lointain: StopMonitoringResponse = JSON.parse(JSON.stringify(MEAUX_RESPONSE));
      const appel = lointain.Siri!.ServiceDelivery!.StopMonitoringDelivery![0].MonitoredStopVisit![0].MonitoredVehicleJourney!.MonitoredCall!;
      appel.ExpectedDepartureTime = '2026-10-30T12:00:00.000Z'; // dans 1 h 18 : il est 10:42 UTC
      appel.AimedDepartureTime = '2026-10-30T12:00:00.000Z';

      const t = await setup({ next: () => of(lointain) });

      // Ce passage (12:00 UTC) devient le dernier de sa carte, après ceux de 11:20 et 11:40 UTC.
      const dernier = [...t.groups()[0].querySelectorAll('.time')].at(-1);
      expect(dernier?.textContent?.replace(/\s+/g, ' ').trim()).toBe('13:00'); // 12:00 UTC = 13:00 à Paris, une seule fois
      expect(dernier?.querySelector('small')).toBeNull();
    });

    it('colore la pastille avec les couleurs de la ligne', async () => {
      const t = await setup();

      const pastille = t.groups()[0].querySelector('.badge') as HTMLElement;
      expect(pastille.style.backgroundColor).toBe('rgb(245, 143, 83)'); // F58F53
    });

    it('affiche l’identifiant de la ligne, en gris, quand son nom est introuvable', async () => {
      const t = await setup({ lines: () => throwError(() => new Error('indisponible')) });

      expect(t.groups().length).toBe(2); // les passages s'affichent quand même
      expect(t.groups()[0].querySelector('app-line-badge')?.textContent?.trim()).toBe('C00914');
      expect((t.groups()[0].querySelector('.badge') as HTMLElement).style.backgroundColor).toBe('rgb(91, 102, 118)');
    });

    it('signale un retard à partir de 2 minutes', async () => {
      const retard: StopMonitoringResponse = JSON.parse(JSON.stringify(MEAUX_RESPONSE));
      const visite = retard.Siri!.ServiceDelivery!.StopMonitoringDelivery![0].MonitoredStopVisit![0];
      visite.MonitoredVehicleJourney!.MonitoredCall!.ExpectedDepartureTime = '2026-10-30T11:03:00.000Z'; // prévu 11:00
      visite.MonitoredVehicleJourney!.MonitoredCall!.DepartureStatus = 'delayed';

      const t = await setup({ next: () => of(retard) });

      expect(t.groups()[0].querySelector('.time.delayed .tag')?.textContent).toContain('+3 min');
    });

    it('indique quand aucun passage n’est disponible (réponse vide, pas une erreur)', async () => {
      const t = await setup({ next: () => of(EMPTY_RESPONSE) });

      expect(t.text('.state')).toContain('Aucun passage en temps réel');
      expect(t.root.querySelector('.state.error')).toBeNull();
      expect(t.groups().length).toBe(0);
    });

    it("refuse un lieu qui n'est pas un arrêt, sans interroger l'API", async () => {
      const t = await setup({ url: '/horaires/poi:8026?label=Ch%C3%A2teau' });

      expect(t.text('.state.error')).toContain('n’est pas un arrêt');
      expect(t.getNextDepartures).not.toHaveBeenCalled();
    });
  });

  describe('erreurs', () => {
    it("affiche l'erreur quand rien n'a pu être chargé", async () => {
      const t = await setup({
        next: () => throwError(() => new PrimApiError('quota', 'Quota dépassé (429) : réessaie plus tard.', 429)),
      });

      expect(t.root.querySelector('.state.error[role="alert"]')?.textContent).toContain('Quota dépassé (429)');
      expect(t.groups().length).toBe(0);
    });

    it('garde les passages affichés quand une actualisation échoue', async () => {
      let appel = 0;
      const t = await setup({
        next: () =>
          ++appel === 1
            ? of(MEAUX_RESPONSE)
            : throwError(() => new PrimApiError('server', 'Le service PRIM est indisponible (503).', 503)),
      });
      expect(t.groups().length).toBe(2);

      t.advance(REFRESH_MS);

      expect(t.groups().length).toBe(2); // l'écran n'est pas vidé
      expect(t.text('.state.error')).toContain('Le service PRIM est indisponible (503).');
      expect(t.text('.state.error')).toContain('Les passages affichés datent de');
    });
  });

  describe('actualisation', () => {
    it('actualise toutes les 30 secondes', async () => {
      const t = await setup();
      expect(t.getNextDepartures).toHaveBeenCalledTimes(1);

      t.advance(REFRESH_MS);
      expect(t.getNextDepartures).toHaveBeenCalledTimes(2);
      t.advance(REFRESH_MS);
      expect(t.getNextDepartures).toHaveBeenCalledTimes(3);
    });

    it('fait avancer les « dans X min » sans nouvelle requête, et retire les passages passés', async () => {
      const t = await setup();
      const avant = t.groups()[0].querySelectorAll('.time')[0].textContent;

      t.advance(15_000); // une horloge interne se met à jour toutes les 15 s, sans requête
      const apres = t.groups()[0].querySelectorAll('.time')[0].textContent;

      expect(t.getNextDepartures).toHaveBeenCalledTimes(1);
      expect(avant).toContain('18 min');
      expect(apres).toContain('17 min');
    });

    it('ne demande rien quand l’onglet est caché, et actualise tout de suite à son retour', async () => {
      const t = await setup();
      expect(t.getNextDepartures).toHaveBeenCalledTimes(1);

      setHidden(true);
      t.advance(5 * REFRESH_MS);
      expect(t.getNextDepartures).toHaveBeenCalledTimes(1); // aucune requête en arrière-plan

      setHidden(false);
      t.advance(1);
      expect(t.getNextDepartures).toHaveBeenCalledTimes(2); // actualisation immédiate au retour
    });

    it('se met en pause au bout de 10 minutes, et reprend avec « Reprendre »', async () => {
      const t = await setup();

      t.advance(AUTO_REFRESH_WINDOW_MS + 1);
      expect(t.text('.updated')).toContain('actualisation automatique en pause');
      expect(t.button('Reprendre')).toBeTruthy();
      const appels = t.getNextDepartures.mock.calls.length;

      t.advance(5 * REFRESH_MS);
      expect(t.getNextDepartures.mock.calls.length).toBe(appels); // plus aucune requête

      t.button('Reprendre')?.click();
      t.advance(1);
      expect(t.getNextDepartures.mock.calls.length).toBe(appels + 1);
      expect(t.button('Actualiser')).toBeTruthy();
      expect(t.text('.updated')).toContain('actualisation automatique toutes les 30 s');
    });

    it('« Actualiser » relance tout de suite et repart pour 10 minutes', async () => {
      const t = await setup();
      t.advance(8 * 60_000); // on approche de la fin de la fenêtre de 10 minutes
      const appels = t.getNextDepartures.mock.calls.length;

      t.button('Actualiser')?.click();
      t.advance(1);
      expect(t.getNextDepartures.mock.calls.length).toBe(appels + 1);

      t.advance(5 * 60_000); // 8 + 5 = 13 min : sans le redémarrage, ce serait déjà en pause
      expect(t.text('.updated')).not.toContain('en pause');
    });
  });

  describe('choix de l’arrêt et filtres', () => {
    it("met l'URL à jour quand on choisit un arrêt, ce qui charge ses passages", async () => {
      const t = await setup({ url: '/horaires' });

      t.component['onPlaceSelected']({ id: 'stop_area:IDFM:71264', name: 'Châtelet (Paris)', embedded_type: 'stop_area' });
      // Avec des minuteries simulées, `whenStable` ne se termine pas : on laisse passer navigation et minuteries.
      await vi.advanceTimersByTimeAsync(50);
      t.harness.detectChanges(); // l'effet qui réagit au nouvel arrêt s'exécute au rafraîchissement de l'écran
      t.advance(1); // puis la minuterie à 0 ms lance la première requête

      expect(decodeURIComponent(t.router.url)).toBe('/horaires/stop_area:IDFM:71264?label=Châtelet (Paris)');
      expect(t.getNextDepartures).toHaveBeenCalledWith('STIF:StopArea:SP:71264:');
      // `/horaires` et `/horaires/:id` sont deux routes : Angular a recréé la page, on lit donc le nouvel élément.
      const page = t.harness.routeNativeElement as HTMLElement;
      expect(page.querySelector('.toolbar h2')?.textContent?.trim()).toBe('Châtelet (Paris)');
    });

    it('propose de filtrer par mode quand plusieurs modes sont présents', async () => {
      const t = await setup();
      const boutons = [...t.root.querySelectorAll('.modes button')].map((b) => b.textContent?.trim());

      expect(boutons).toEqual(['Tous', 'Bus', 'Train Transilien']);

      t.button('Bus')?.click();
      t.harness.detectChanges();
      expect(t.groups().length).toBe(1);
      expect(t.groups()[0].textContent).toContain('vers Gare de La Ferté');
      expect(t.button('Bus')?.getAttribute('aria-pressed')).toBe('true');

      t.button('Tous')?.click();
      t.harness.detectChanges();
      expect(t.groups().length).toBe(2);
    });

    it('ne propose pas de filtre quand les lignes sont inconnues', async () => {
      const t = await setup({ lines: () => of({ lines: [] }) });

      expect(t.root.querySelector('.modes')).toBeNull();
      expect(t.groups().length).toBe(2);
    });
  });
});
