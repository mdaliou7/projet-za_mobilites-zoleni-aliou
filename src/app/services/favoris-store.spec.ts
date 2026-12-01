import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { lireFavoris, trajetId } from '../models/favoris.models';
import { Place } from '../models/lieux.models';
import { FavorisStore } from './favoris-store';

const chatelet: Place = {
  id: 'stop_area:IDFM:71264',
  name: 'Châtelet (Paris)',
  embedded_type: 'stop_area',
};

const tolbiac: Place = {
  id: '2.364828;48.826953',
  name: '90 Rue de Tolbiac (Paris)',
  embedded_type: 'address',
};

describe('FavorisStore', () => {
  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({});
  });

  it('démarre vide quand localStorage ne contient rien', () => {
    const store = TestBed.inject(FavorisStore);
    expect(store.lieux()).toEqual([]);
    expect(store.trajets()).toEqual([]);
    expect(store.total()).toBe(0);
  });

  it('ajoute, persiste et retire un lieu ou un arrêt', () => {
    const store = TestBed.inject(FavorisStore);

    store.basculerLieu(chatelet);
    expect(store.estLieuFavori(chatelet.id)).toBe(true);
    expect(store.lieux()).toEqual([chatelet]);
    expect(store.total()).toBe(1);

    // Persiste bien dans localStorage.
    const brut = localStorage.getItem('za-favoris');
    expect(lireFavoris(brut).lieux).toEqual([chatelet]);

    // Un second clic retire le favori.
    store.basculerLieu(chatelet);
    expect(store.estLieuFavori(chatelet.id)).toBe(false);
    expect(store.lieux()).toEqual([]);
  });

  it('ajoute, évite les doublons et retire un trajet', () => {
    const store = TestBed.inject(FavorisStore);
    const trajet = {
      from: chatelet.id,
      fromLabel: chatelet.name,
      to: tolbiac.id,
      toLabel: tolbiac.name,
    };

    store.basculerTrajet(trajet);
    expect(store.estTrajetFavori(chatelet.id, tolbiac.id)).toBe(true);
    expect(store.trajets()).toHaveLength(1);
    expect(store.trajets()[0].id).toBe(trajetId(chatelet.id, tolbiac.id));

    store.retirerTrajet(trajetId(chatelet.id, tolbiac.id));
    expect(store.estTrajetFavori(chatelet.id, tolbiac.id)).toBe(false);
    expect(store.trajets()).toEqual([]);
  });

  it('relit les favoris déjà enregistrés dans localStorage et ignore les données corrompues', () => {
    localStorage.setItem(
      'za-favoris',
      JSON.stringify({
        lieux: [chatelet, { id: '', name: 'Invalide' }],
        trajets: [{ from: 'a', fromLabel: 'A', to: 'b', toLabel: 'B' }, 'invalide'],
      }),
    );

    const store = TestBed.inject(FavorisStore);
    expect(store.lieux()).toEqual([chatelet]);
    expect(store.trajets()).toEqual([{ id: 'a>b', from: 'a', fromLabel: 'A', to: 'b', toLabel: 'B' }]);

    expect(lireFavoris('{json cassé')).toEqual({ lieux: [], trajets: [] });
  });
});
