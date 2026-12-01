import { Service, computed, signal } from '@angular/core';
import {
  FavoriLieu,
  FavoriTrajet,
  FavorisStockes,
  lireFavoris,
  trajetId,
} from '../models/favoris.models';
import { Place } from '../models/lieux.models';

/**
 * Les favoris de l'utilisateur, gardés dans le navigateur (`localStorage`) : ils survivent à un
 * rechargement de la page. Un seul service pour toute l'appli, donc la page Lieux, l'Itinéraire et la
 * page Favoris voient toujours la même liste, et tout se met à jour tout seul (signals).
 */
@Service()
export class FavorisStore {
  private static readonly STORAGE_KEY = 'za-favoris';

  private readonly etat = signal<FavorisStockes>(this.charger());

  readonly lieux = computed(() => this.etat().lieux);
  readonly trajets = computed(() => this.etat().trajets);
  readonly total = computed(() => this.etat().lieux.length + this.etat().trajets.length);

  // --- Lieux et arrêts -------------------------------------------------------------------------

  estLieuFavori(id: string): boolean {
    return this.etat().lieux.some((lieu) => lieu.id === id);
  }

  /** Ajoute le lieu s'il n'y est pas, le retire sinon (un seul bouton ⭐ pour les deux). */
  basculerLieu(place: Place): void {
    if (this.estLieuFavori(place.id)) {
      this.retirerLieu(place.id);
      return;
    }
    const lieu: FavoriLieu = { id: place.id, name: place.name, embedded_type: place.embedded_type };
    this.maj({ ...this.etat(), lieux: [lieu, ...this.etat().lieux] });
  }

  retirerLieu(id: string): void {
    this.maj({ ...this.etat(), lieux: this.etat().lieux.filter((lieu) => lieu.id !== id) });
  }

  // --- Trajets ---------------------------------------------------------------------------------

  estTrajetFavori(from: string, to: string): boolean {
    const id = trajetId(from, to);
    return this.etat().trajets.some((trajet) => trajet.id === id);
  }

  basculerTrajet(trajet: Omit<FavoriTrajet, 'id'>): void {
    const id = trajetId(trajet.from, trajet.to);
    if (this.estTrajetFavori(trajet.from, trajet.to)) {
      this.retirerTrajet(id);
      return;
    }
    this.maj({ ...this.etat(), trajets: [{ ...trajet, id }, ...this.etat().trajets] });
  }

  retirerTrajet(id: string): void {
    this.maj({ ...this.etat(), trajets: this.etat().trajets.filter((trajet) => trajet.id !== id) });
  }

  // --- Stockage --------------------------------------------------------------------------------

  private maj(etat: FavorisStockes): void {
    this.etat.set(etat);
    try {
      localStorage.setItem(FavorisStore.STORAGE_KEY, JSON.stringify(etat));
    } catch {
      // Stockage indisponible (navigation privée…) : les favoris restent en mémoire jusqu'au rechargement.
    }
  }

  private charger(): FavorisStockes {
    try {
      return lireFavoris(localStorage.getItem(FavorisStore.STORAGE_KEY));
    } catch {
      return lireFavoris(null);
    }
  }
}
