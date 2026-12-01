import { HttpClient, HttpParams } from '@angular/common/http';
import { Service, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { PRIM_BASE_URL, PRIM_NAVITIA_URL } from '../config/prim.config';
import { NavitiaDeparturesResponse, StopMonitoringResponse } from '../models/horaires.models';

/** Prochains passages en temps réel (SIRI Lite) et horaires prévus en secours (Calculateur Navitia). */
@Service()
export class HorairesApi {
  private readonly http = inject(HttpClient);

  /**
   * `monitoringRef` est un identifiant du référentiel d'arrêts, différent de ceux du Calculateur :
   * `STIF:StopArea:SP:71264:` (zone d'arrêts, à privilégier) ou `STIF:StopPoint:Q:XXXXX:` (quai,
   * un seul sens). Le temps réel n'existe que sur une partie du réseau.
   */
  getNextDepartures(monitoringRef: string): Observable<StopMonitoringResponse> {
    const params = new HttpParams().set('MonitoringRef', monitoringRef);
    return this.http.get<StopMonitoringResponse>(`${PRIM_BASE_URL}/stop-monitoring`, { params });
  }

  /** Horaires théoriques d'une zone d'arrêts (`stop_area:IDFM:71264`), utiles quand le temps réel SIRI est vide. */
  getScheduledDepartures(stopAreaId: string, count = 1): Observable<NavitiaDeparturesResponse> {
    const params = new HttpParams().set('count', count);
    return this.http.get<NavitiaDeparturesResponse>(
      `${PRIM_NAVITIA_URL}/stop_areas/${encodeURIComponent(stopAreaId)}/departures`,
      { params },
    );
  }
}
