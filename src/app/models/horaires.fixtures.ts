import { StopMonitoringResponse } from './horaires.models';

/** Instant « maintenant » des tests : 2026-10-30 à 10:42 UTC, soit 11h42 à Paris (heure d'hiver). */
export const NOW = Date.parse('2026-10-30T10:42:00.000Z');

type Visit = NonNullable<
  NonNullable<NonNullable<StopMonitoringResponse['Siri']>['ServiceDelivery']>['StopMonitoringDelivery']
>[number]['MonitoredStopVisit'];

function visit(
  line: string,
  direction: string,
  destination: string,
  expected: string,
  aimed: string,
  status: string,
): NonNullable<Visit>[number] {
  return {
    RecordedAtTime: '2026-10-30T10:30:00.000Z',
    MonitoredVehicleJourney: {
      LineRef: { value: `STIF:Line::${line}:` },
      DirectionName: [{ value: direction }],
      DestinationName: [{ value: destination }],
      MonitoredCall: {
        StopPointName: [{ value: 'Gare de Meaux Qu' }],
        ExpectedDepartureTime: expected,
        AimedDepartureTime: aimed,
        DepartureStatus: status,
        VehicleAtStop: false,
      },
    },
  };
}

/**
 * Réponse réduite de Prochains passages pour Meaux (2026-10-30), **dans le désordre de l'API** : trois passages
 * de la ligne C00914, deux de la C00941 (dont un déjà passé et en retard) et un passage déjà passé sans statut.
 */
export const MEAUX_RESPONSE: StopMonitoringResponse = {
  Siri: {
    ServiceDelivery: {
      StopMonitoringDelivery: [
        {
          MonitoredStopVisit: [
            visit('C00914', 'A', "Gare de Val d'Eu", '2026-10-30T11:00:00.000Z', '2026-10-30T11:00:00.000Z', 'onTime'),
            visit('C00941', 'R', 'Gare de La Ferté', '2026-10-30T10:32:30.000Z', '2026-10-30T10:30:00.000Z', 'delayed'),
            visit('C00914', 'A', "Gare de Val d'Eu", '2026-10-30T11:20:04.000Z', '2026-10-30T11:20:00.000Z', 'onTime'),
            visit('C00941', 'R', 'Gare de La Ferté', '2026-10-30T11:32:00.000Z', '2026-10-30T11:32:00.000Z', 'onTime'),
            visit('C00957', 'R', 'Gare de Meaux -', '2026-10-30T10:14:39.000Z', '2026-10-30T10:15:00.000Z', ''),
            visit('C00914', 'A', "Gare de Val d'Eu", '2026-10-30T11:40:00.000Z', '2026-10-30T11:40:00.000Z', 'onTime'),
          ],
        },
      ],
    },
  },
};

/** Réponse réelle pour un arrêt inconnu ou sans temps réel : HTTP 200 avec une liste vide (pas une erreur). */
export const EMPTY_RESPONSE: StopMonitoringResponse = {
  Siri: { ServiceDelivery: { StopMonitoringDelivery: [{ MonitoredStopVisit: [] }] } },
};
