/**
 * API Prochains passages (SIRI Lite) : `/stop-monitoring`.
 * Types établis d'après de vraies réponses (2026-10-30, Meaux et Châtelet). Contrairement à `/journeys`,
 * les heures sont en **UTC** (`2026-10-30T11:00:00.000Z`) : on les convertit en heure de Paris à l'affichage.
 */

// --- Réponse brute de l'API -------------------------------------------------------------------

export interface SiriText {
  value: string;
}

export interface MonitoredCall {
  /** Souvent tronqué (« Gare de Meaux Qu ») : on affiche plutôt le nom du lieu choisi. */
  StopPointName?: SiriText[];
  ExpectedDepartureTime?: string;
  ExpectedArrivalTime?: string;
  AimedDepartureTime?: string;
  AimedArrivalTime?: string;
  /** `onTime`, `delayed`, `cancelled`… ou vide quand l'information manque. */
  DepartureStatus?: string;
  ArrivalStatus?: string;
  VehicleAtStop?: boolean;
}

export interface MonitoredStopVisit {
  RecordedAtTime?: string;
  MonitoredVehicleJourney?: {
    /** Identifiant technique : `STIF:Line::C01371:` (pas le nom « 1 »). */
    LineRef?: SiriText;
    /** `A` (aller) ou `R` (retour). */
    DirectionName?: SiriText[];
    DestinationName?: SiriText[];
    MonitoredCall?: MonitoredCall;
  };
}

export interface StopMonitoringResponse {
  Siri?: {
    ServiceDelivery?: {
      StopMonitoringDelivery?: { MonitoredStopVisit?: MonitoredStopVisit[] }[];
    };
  };
}

/** Départ théorique renvoyé par le Calculateur Navitia (`/stop_areas/{id}/departures`), en secours si SIRI est vide. */
export interface NavitiaDeparture {
  display_informations?: {
    code?: string;
    label?: string;
    direction?: string;
    commercial_mode?: string;
    color?: string;
    text_color?: string;
  };
  stop_date_time?: {
    departure_date_time?: string;
  };
}

export interface NavitiaDeparturesResponse {
  departures?: NavitiaDeparture[];
}

// --- Modèle utilisé par l'appli ---------------------------------------------------------------

export type DepartureStatus = 'onTime' | 'delayed' | 'cancelled' | 'unknown';

/** Un passage à l'arrêt. Les heures sont des instants (millisecondes depuis 1970), donc sans fuseau. */
export interface Departure {
  lineRef: string;
  /** `A`, `R`, ou vide si l'API ne le dit pas. */
  direction: string;
  destination: string;
  expectedAt: number;
  aimedAt?: number;
  status: DepartureStatus;
}

/** Les passages d'une même ligne dans un même sens, du plus proche au plus lointain. */
export interface DepartureGroup {
  key: string;
  lineRef: string;
  direction: string;
  destination: string;
  departures: Departure[];
}

// --- Identifiants -----------------------------------------------------------------------------

/**
 * `stop_area:IDFM:68963` (Calculateur) → `STIF:StopArea:SP:68963:` (Prochains passages). Vérifié en réel sur
 * Meaux et Châtelet. `null` si ce n'est pas une zone d'arrêts (adresse, lieu d'intérêt…).
 */
export function monitoringRefOf(stopAreaId: string): string | null {
  const match = /^stop_area:IDFM:(\d+)$/.exec(stopAreaId);
  return match ? `STIF:StopArea:SP:${match[1]}:` : null;
}

/** `STIF:Line::C01371:` (Prochains passages) → `line:IDFM:C01371` (Calculateur). */
export function navitiaLineId(lineRef: string): string | null {
  const match = /^STIF:Line::(C\d+):$/.exec(lineRef);
  return match ? `line:IDFM:${match[1]}` : null;
}

/** `STIF:Line::C01371:` → `C01371` : de quoi afficher quelque chose quand le nom de la ligne est inconnu. */
export function shortLineRef(lineRef: string): string {
  return /^STIF:Line::(.+):$/.exec(lineRef)?.[1] ?? lineRef;
}

// --- Lecture de la réponse --------------------------------------------------------------------

function toStatus(raw: string | undefined): DepartureStatus {
  switch (raw) {
    case 'onTime':
    case 'early':
      return 'onTime';
    case 'delayed':
      return 'delayed';
    case 'cancelled':
      return 'cancelled';
    default:
      return 'unknown';
  }
}

function parseInstant(value: string | undefined): number | undefined {
  const time = value ? Date.parse(value) : NaN;
  return Number.isNaN(time) ? undefined : time;
}

/** Les passages de la réponse. Une visite sans ligne ou sans heure exploitable est ignorée. */
export function toDepartures(response: StopMonitoringResponse): Departure[] {
  const visits = response.Siri?.ServiceDelivery?.StopMonitoringDelivery?.[0]?.MonitoredStopVisit ?? [];
  const departures: Departure[] = [];
  for (const visit of visits) {
    const journey = visit.MonitoredVehicleJourney;
    const call = journey?.MonitoredCall;
    const lineRef = journey?.LineRef?.value;
    const expectedAt =
      parseInstant(call?.ExpectedDepartureTime) ??
      parseInstant(call?.ExpectedArrivalTime) ??
      parseInstant(call?.AimedDepartureTime) ??
      parseInstant(call?.AimedArrivalTime);
    if (!journey || !lineRef || expectedAt === undefined) {
      continue;
    }
    departures.push({
      lineRef,
      direction: journey.DirectionName?.[0]?.value ?? '',
      destination: journey.DestinationName?.[0]?.value ?? '',
      expectedAt,
      aimedAt: parseInstant(call?.AimedDepartureTime) ?? parseInstant(call?.AimedArrivalTime),
      status: toStatus(call?.DepartureStatus ?? call?.ArrivalStatus),
    });
  }
  return departures;
}

/**
 * Passages à venir, du plus proche au plus lointain. L'API ne trie pas et renvoie parfois des passages déjà
 * passés : on garde ceux d'il y a moins d'une minute (le véhicule est peut-être encore à quai).
 */
export function upcoming(departures: Departure[], now: number, graceMs = 60_000): Departure[] {
  return departures.filter((d) => d.expectedAt >= now - graceMs).sort((a, b) => a.expectedAt - b.expectedAt);
}

/**
 * Regroupe par ligne et par sens (une carte par ligne et direction), en gardant les `perGroup` premiers
 * passages. Les groupes sont triés par leur prochain passage. À appeler sur des passages déjà triés.
 */
export function groupDepartures(departures: Departure[], perGroup = 3): DepartureGroup[] {
  const groups = new Map<string, DepartureGroup>();
  for (const departure of departures) {
    const key = `${departure.lineRef}|${departure.direction || departure.destination}`;
    let group = groups.get(key);
    if (!group) {
      group = { key, lineRef: departure.lineRef, direction: departure.direction, destination: departure.destination, departures: [] };
      groups.set(key, group);
    }
    if (group.departures.length < perGroup) {
      group.departures.push(departure);
    }
  }
  return [...groups.values()].sort((a, b) => a.departures[0].expectedAt - b.departures[0].expectedAt);
}

// --- Affichage --------------------------------------------------------------------------------

const PARIS_TIME = new Intl.DateTimeFormat('fr-FR', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Paris' });

/** Instant → `12:00`, en heure de Paris (heure d'hiver ou d'été selon la date). */
export function formatParisTime(instant: number): string {
  return PARIS_TIME.format(instant);
}

/** « Maintenant », « 4 min » ; au-delà d'une heure, l'heure de passage (« 13:25 »). */
export function waitLabel(expectedAt: number, now: number): string {
  const minutes = Math.floor((expectedAt - now) / 60_000);
  if (minutes < 1) {
    return 'Maintenant';
  }
  return minutes < 60 ? `${minutes} min` : formatParisTime(expectedAt);
}

/** Retard en minutes (2 min ou plus), sinon `0`. */
export function delayMinutes(departure: Departure): number {
  if (departure.aimedAt === undefined) {
    return 0;
  }
  const minutes = Math.round((departure.expectedAt - departure.aimedAt) / 60_000);
  return minutes >= 2 ? minutes : 0;
}
