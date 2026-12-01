import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { PRIM_BASE_URL, PRIM_NAVITIA_URL } from '../config/prim.config';
import { HorairesApi } from './horaires-api';

describe('HorairesApi', () => {
  let api: HorairesApi;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    api = TestBed.inject(HorairesApi);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpMock.verify());

  it('getNextDepartures appelle /stop-monitoring avec MonitoringRef', () => {
    api.getNextDepartures('STIF:StopArea:SP:71264:').subscribe();

    const req = httpMock.expectOne((r) => r.url === `${PRIM_BASE_URL}/stop-monitoring`);
    expect(req.request.params.get('MonitoringRef')).toBe('STIF:StopArea:SP:71264:');
    req.flush({});
  });

  it('getScheduledDepartures appelle /stop_areas/{id}/departures sur Navitia', () => {
    api.getScheduledDepartures('stop_area:IDFM:71264', 2).subscribe();

    const req = httpMock.expectOne(
      (r) => r.url === `${PRIM_NAVITIA_URL}/stop_areas/stop_area%3AIDFM%3A71264/departures`,
    );
    expect(req.request.params.get('count')).toBe('2');
    req.flush({ departures: [] });
  });
});
