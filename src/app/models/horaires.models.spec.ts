import { describe, expect, it } from 'vitest';
import { EMPTY_RESPONSE, MEAUX_RESPONSE, NOW } from './horaires.fixtures';
import {
  Departure,
  delayMinutes,
  formatParisTime,
  groupDepartures,
  monitoringRefOf,
  navitiaLineId,
  shortLineRef,
  toDepartures,
  upcoming,
  waitLabel,
} from './horaires.models';

describe('horaires.models', () => {
  describe('identifiants', () => {
    it('convertit une zone d’arrêts du Calculateur en référence de Prochains passages', () => {
      expect(monitoringRefOf('stop_area:IDFM:68963')).toBe('STIF:StopArea:SP:68963:'); // Meaux
      expect(monitoringRefOf('stop_area:IDFM:71264')).toBe('STIF:StopArea:SP:71264:'); // Châtelet
    });

    it('refuse ce qui n’est pas une zone d’arrêts', () => {
      expect(monitoringRefOf('2.364828;48.826953')).toBeNull(); // adresse
      expect(monitoringRefOf('poi:8026')).toBeNull();
      expect(monitoringRefOf('stop_area:IDFM:abc')).toBeNull();
      expect(monitoringRefOf('')).toBeNull();
    });

    it('convertit la référence d’une ligne', () => {
      expect(navitiaLineId('STIF:Line::C01371:')).toBe('line:IDFM:C01371');
      expect(navitiaLineId('autre chose')).toBeNull();
      expect(shortLineRef('STIF:Line::C01371:')).toBe('C01371');
      expect(shortLineRef('inconnu')).toBe('inconnu');
    });
  });

  describe('toDepartures', () => {
    it('lit les passages de la vraie réponse', () => {
      const departures = toDepartures(MEAUX_RESPONSE);

      expect(departures.length).toBe(6);
      expect(departures[0]).toEqual({
        lineRef: 'STIF:Line::C00914:',
        direction: 'A',
        destination: "Gare de Val d'Eu",
        expectedAt: Date.parse('2026-10-30T11:00:00.000Z'),
        aimedAt: Date.parse('2026-10-30T11:00:00.000Z'),
        status: 'onTime',
      });
    });

    it('traduit les statuts, et « inconnu » quand l’API ne dit rien', () => {
      const statuts = toDepartures(MEAUX_RESPONSE).map((d) => d.status);

      expect(statuts).toEqual(['onTime', 'delayed', 'onTime', 'onTime', 'unknown', 'onTime']);
    });

    it('renvoie une liste vide pour un arrêt sans temps réel (réponse 200 vide)', () => {
      expect(toDepartures(EMPTY_RESPONSE)).toEqual([]);
      expect(toDepartures({})).toEqual([]);
    });

    it('ignore une visite sans ligne ou sans heure exploitable', () => {
      const response = {
        Siri: {
          ServiceDelivery: {
            StopMonitoringDelivery: [
              {
                MonitoredStopVisit: [
                  { MonitoredVehicleJourney: { MonitoredCall: { ExpectedDepartureTime: '2026-10-30T11:00:00.000Z' } } },
                  { MonitoredVehicleJourney: { LineRef: { value: 'STIF:Line::C1:' }, MonitoredCall: {} } },
                  { MonitoredVehicleJourney: { LineRef: { value: 'STIF:Line::C1:' }, MonitoredCall: { ExpectedDepartureTime: 'pas une date' } } },
                  { MonitoredVehicleJourney: { LineRef: { value: 'STIF:Line::C1:' }, MonitoredCall: { ExpectedArrivalTime: '2026-10-30T11:05:00.000Z' } } },
                ],
              },
            ],
          },
        },
      };

      const departures = toDepartures(response);

      expect(departures.length).toBe(1);
      expect(departures[0].expectedAt).toBe(Date.parse('2026-10-30T11:05:00.000Z')); // heure d'arrivée à défaut de départ
    });
  });

  describe('upcoming', () => {
    it('écarte les passages déjà passés et trie du plus proche au plus lointain', () => {
      const result = upcoming(toDepartures(MEAUX_RESPONSE), NOW);

      expect(result.map((d) => new Date(d.expectedAt).toISOString().slice(11, 16))).toEqual([
        '11:00',
        '11:20',
        '11:32',
        '11:40',
      ]);
    });

    it('garde un passage de moins d’une minute (le véhicule est peut-être encore à quai)', () => {
      const departures: Departure[] = [
        { lineRef: 'L', direction: 'A', destination: 'X', expectedAt: NOW - 30_000, status: 'onTime' },
        { lineRef: 'L', direction: 'A', destination: 'X', expectedAt: NOW - 90_000, status: 'onTime' },
      ];

      expect(upcoming(departures, NOW).length).toBe(1);
    });
  });

  describe('groupDepartures', () => {
    it('fait une carte par ligne et par sens, triées par prochain passage', () => {
      const groups = groupDepartures(upcoming(toDepartures(MEAUX_RESPONSE), NOW));

      expect(groups.map((g) => `${g.lineRef} ${g.direction}`)).toEqual([
        'STIF:Line::C00914: A', // 11:00
        'STIF:Line::C00941: R', // 11:32
      ]);
      expect(groups[0].destination).toBe("Gare de Val d'Eu");
      expect(groups[0].departures.length).toBe(3);
      expect(groups[1].departures.length).toBe(1);
    });

    it('limite le nombre de passages par carte', () => {
      const groups = groupDepartures(upcoming(toDepartures(MEAUX_RESPONSE), NOW), 2);

      expect(groups[0].departures.length).toBe(2);
    });

    it('sépare deux sens d’une même ligne', () => {
      const departures: Departure[] = [
        { lineRef: 'STIF:Line::C1:', direction: 'A', destination: 'Nord', expectedAt: NOW + 60_000, status: 'onTime' },
        { lineRef: 'STIF:Line::C1:', direction: 'R', destination: 'Sud', expectedAt: NOW + 120_000, status: 'onTime' },
      ];

      expect(groupDepartures(departures).length).toBe(2);
    });
  });

  describe('affichage', () => {
    it('convertit l’heure UTC en heure de Paris, hiver comme été', () => {
      expect(formatParisTime(Date.parse('2026-10-30T11:00:00.000Z'))).toBe('12:00'); // UTC+1
      expect(formatParisTime(Date.parse('2026-07-01T10:00:00.000Z'))).toBe('12:00'); // UTC+2
      expect(formatParisTime(Date.parse('2026-12-01T22:30:00.000Z'))).toBe('23:30');
    });

    it('affiche « Maintenant », des minutes, puis l’heure de passage', () => {
      expect(waitLabel(NOW + 20_000, NOW)).toBe('Maintenant');
      expect(waitLabel(NOW - 30_000, NOW)).toBe('Maintenant'); // encore à quai
      expect(waitLabel(NOW + 4 * 60_000 + 10_000, NOW)).toBe('4 min');
      expect(waitLabel(NOW + 59 * 60_000, NOW)).toBe('59 min');
      expect(waitLabel(NOW + 90 * 60_000, NOW)).toBe('13:12'); // 10:42 UTC + 1 h 30 = 12:12 UTC = 13:12 Paris
    });

    it('calcule le retard à partir de 2 minutes', () => {
      const base: Departure = { lineRef: 'L', direction: 'A', destination: 'X', expectedAt: 0, status: 'delayed' };
      const aimed = Date.parse('2026-10-30T11:00:00.000Z');

      expect(delayMinutes({ ...base, aimedAt: aimed, expectedAt: aimed + 150_000 })).toBe(3); // 2 min 30 → 3
      expect(delayMinutes({ ...base, aimedAt: aimed, expectedAt: aimed + 4_000 })).toBe(0); // 4 s : pas un retard
      expect(delayMinutes({ ...base, expectedAt: aimed })).toBe(0); // heure prévue inconnue
    });
  });
});
