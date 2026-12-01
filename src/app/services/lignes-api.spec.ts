import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { PRIM_NAVITIA_URL } from '../config/prim.config';
import { LignesApi } from './lignes-api';

describe('LignesApi', () => {
  // L'identifiant est encodé dans le chemin, comme pour les autres appels Navitia de PRIM.
  const url = (id: string) => `${PRIM_NAVITIA_URL}/stop_areas/${encodeURIComponent(id)}/lines`;
  let api: LignesApi;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    api = TestBed.inject(LignesApi);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpMock.verify());

  it("appelle /stop_areas/{id}/lines avec l'identifiant encodé", () => {
    api.getLinesOfStopArea('stop_area:IDFM:68963').subscribe();

    const req = httpMock.expectOne((r) => r.url === url('stop_area:IDFM:68963'));
    expect(req.request.url).toContain('stop_area%3AIDFM%3A68963');
    expect(req.request.params.get('count')).toBe('100');
    req.flush({ lines: [] });
  });

  it('ne refait pas la requête pour un arrêt déjà demandé', () => {
    let reponses = 0;
    api.getLinesOfStopArea('stop_area:IDFM:68963').subscribe(() => reponses++);
    httpMock.expectOne((r) => r.url === url('stop_area:IDFM:68963')).flush({ lines: [{ id: 'line:IDFM:C00914', code: 'P' }] });

    api.getLinesOfStopArea('stop_area:IDFM:68963').subscribe(() => reponses++);
    httpMock.expectNone((r) => r.url === url('stop_area:IDFM:68963'));

    expect(reponses).toBe(2);
  });

  it('fait une requête par arrêt', () => {
    api.getLinesOfStopArea('stop_area:IDFM:68963').subscribe();
    api.getLinesOfStopArea('stop_area:IDFM:71264').subscribe();

    const requetes = httpMock.match((r) => r.url.includes('/stop_areas/'));
    expect(requetes.length).toBe(2);
    requetes.forEach((r) => r.flush({ lines: [] }));
  });

  it('ne garde pas une requête en erreur : on peut réessayer', () => {
    let erreur: unknown;
    api.getLinesOfStopArea('stop_area:IDFM:68963').subscribe({ error: (e: unknown) => (erreur = e) });
    httpMock.expectOne((r) => r.url === url('stop_area:IDFM:68963')).flush('KO', { status: 500, statusText: 'Server Error' });
    expect(erreur).toBeTruthy();

    api.getLinesOfStopArea('stop_area:IDFM:68963').subscribe();
    httpMock.expectOne((r) => r.url === url('stop_area:IDFM:68963')).flush({ lines: [] });
  });
});
