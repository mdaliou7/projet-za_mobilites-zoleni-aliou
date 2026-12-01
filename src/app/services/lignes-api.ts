import { HttpClient, HttpParams } from '@angular/common/http';
import { Service, inject } from '@angular/core';
import { Observable, catchError, shareReplay, throwError } from 'rxjs';
import { PRIM_NAVITIA_URL } from '../config/prim.config';
import { LinesResponse } from '../models/lignes.models';

/** Nom, couleur et mode des lignes (API Calculateur). */
@Service()
export class LignesApi {
  private readonly http = inject(HttpClient);
  private readonly cache = new Map<string, Observable<LinesResponse>>();

  /**
   * Les lignes qui desservent une zone d'arrêts (`stop_area:IDFM:68963`). Les prochains passages ne donnent
   * que l'identifiant technique d'une ligne : cet appel permet d'afficher sa pastille et son mode.
   *
   * Les lignes d'un arrêt changent très rarement : la réponse est gardée en mémoire (une requête par arrêt et
   * par session). Une erreur n'est pas gardée, pour pouvoir réessayer.
   */
  getLinesOfStopArea(stopAreaId: string): Observable<LinesResponse> {
    let request$ = this.cache.get(stopAreaId);
    if (!request$) {
      const params = new HttpParams().set('count', 100);
      request$ = this.http
        .get<LinesResponse>(`${PRIM_NAVITIA_URL}/stop_areas/${encodeURIComponent(stopAreaId)}/lines`, { params })
        .pipe(
          catchError((error: unknown) => {
            this.cache.delete(stopAreaId);
            return throwError(() => error);
          }),
          shareReplay(1),
        );
      this.cache.set(stopAreaId, request$);
    }
    return request$;
  }
}
