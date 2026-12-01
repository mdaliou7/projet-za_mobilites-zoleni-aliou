import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NavitiaDeparturesResponse, StopMonitoringResponse } from '../../models/horaires.models';
import { JourneysResponse } from '../../models/itineraire.models';
import { FavorisStore } from '../../services/favoris-store';
import { HorairesApi } from '../../services/horaires-api';
import { ItineraireApi } from '../../services/itineraire-api';
import { Favoris } from './favoris';

function reponsePassage(destination: string, dansMinutes: number): StopMonitoringResponse {
  const expected = new Date(Date.now() + dansMinutes * 60_000).toISOString();
  return {
    Siri: {
      ServiceDelivery: {
        StopMonitoringDelivery: [
          {
            MonitoredStopVisit: [
              {
                MonitoredVehicleJourney: {
                  LineRef: { value: 'STIF:Line::C01371:' },
                  DestinationName: [{ value: destination }],
                  MonitoredCall: { ExpectedDepartureTime: expected, DepartureStatus: 'onTime' },
                },
              },
            ],
          },
        ],
      },
    },
  };
}

const reponsePrevue: NavitiaDeparturesResponse = {
  departures: [
    {
      display_informations: { code: '14', direction: "Aéroport d'Orly", color: '640082', text_color: 'FFFFFF' },
      stop_date_time: { departure_date_time: '20261201T222500' },
    },
  ],
};

const reponseTrajet: JourneysResponse = {
  journeys: [
    {
      duration: 1320,
      departure_date_time: '20261201T221500',
      arrival_date_time: '20261201T223700',
      nb_transfers: 0,
      sections: [],
    },
  ],
};

describe('Favoris', () => {
  beforeEach(() => localStorage.clear());

  function setup(
    options: {
      horaires?: () => ReturnType<HorairesApi['getNextDepartures']>;
      prevus?: () => ReturnType<HorairesApi['getScheduledDepartures']>;
      itineraire?: () => ReturnType<ItineraireApi['getJourneys']>;
    } = {},
  ) {
    const getNextDepartures = vi.fn(options.horaires ?? (() => of(reponsePassage('La Défense', 4))));
    const getScheduledDepartures = vi.fn(options.prevus ?? (() => of(reponsePrevue)));
    const getJourneys = vi.fn(options.itineraire ?? (() => of(reponseTrajet)));

    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: HorairesApi, useValue: { getNextDepartures, getScheduledDepartures } },
        { provide: ItineraireApi, useValue: { getJourneys } },
      ],
    });

    const store = TestBed.inject(FavorisStore);
    return {
      store,
      getNextDepartures,
      getScheduledDepartures,
      getJourneys,
      create() {
        const fixture = TestBed.createComponent(Favoris);
        fixture.detectChanges();
        return { fixture, root: fixture.nativeElement as HTMLElement };
      },
    };
  }

  it("affiche l'état vide sans appeler les API quand aucun favori n'est enregistré", () => {
    const t = setup();
    const { root } = t.create();

    expect(root.querySelector('h1')?.textContent).toContain('Favoris');
    expect(root.querySelector('.empty')?.textContent).toContain('Aucun favori enregistré');
    expect(t.getNextDepartures).not.toHaveBeenCalled();
    expect(t.getJourneys).not.toHaveBeenCalled();
  });

  it("affiche les arrêts et trajets favoris, les actualise via l'API et permet de les retirer", () => {
    const t = setup();
    t.store.basculerLieu({ id: 'stop_area:IDFM:71264', name: 'Châtelet (Paris)', embedded_type: 'stop_area' });
    t.store.basculerTrajet({
      from: 'stop_area:IDFM:71264',
      fromLabel: 'Châtelet',
      to: 'stop_area:IDFM:68963',
      toLabel: 'Meaux',
    });

    const { fixture, root } = t.create();

    expect(t.getNextDepartures).toHaveBeenCalledWith('STIF:StopArea:SP:71264:');
    expect(t.getScheduledDepartures).not.toHaveBeenCalled();
    expect(t.getJourneys).toHaveBeenCalledWith('stop_area:IDFM:71264', 'stop_area:IDFM:68963', { count: 1 });
    expect(root.textContent).toContain('Châtelet (Paris)');
    expect(root.textContent).toContain('Temps réel — vers La Défense');
    expect(root.textContent).toContain('Châtelet → Meaux');
    expect(root.textContent).toContain('22 min (22:15 → 22:37)');

    const boutonsRetirer = [...root.querySelectorAll('button')].filter((b) => b.textContent?.trim() === 'Retirer');
    expect(boutonsRetirer).toHaveLength(2);
    boutonsRetirer[0].click();
    boutonsRetirer[1].click();
    fixture.detectChanges();

    expect(root.querySelector('.empty')).toBeTruthy();
  });

  it('bascule sur les horaires prévus (Navitia) quand le temps réel SIRI est vide', () => {
    const t = setup({ horaires: () => of({}) });
    t.store.basculerLieu({ id: 'stop_area:IDFM:71264', name: 'Châtelet (Paris)', embedded_type: 'stop_area' });

    const { root } = t.create();

    expect(t.getScheduledDepartures).toHaveBeenCalledWith('stop_area:IDFM:71264', 1);
    expect(root.querySelector('app-line-badge')?.textContent?.trim()).toBe('14');
    expect(root.textContent).toContain("Horaire prévu — vers Aéroport d'Orly à 22:25");
  });

  it("affiche l'erreur si le rafraîchissement API échoue", () => {
    const t = setup({ horaires: () => throwError(() => new Error('Quota dépassé')) });
    t.store.basculerLieu({ id: 'stop_area:IDFM:71264', name: 'Châtelet', embedded_type: 'stop_area' });

    const { root } = t.create();

    expect(root.querySelector('.live.error[role="alert"]')?.textContent).toContain('Quota dépassé');
  });
});
