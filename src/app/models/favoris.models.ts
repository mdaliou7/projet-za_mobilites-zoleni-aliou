/**
 * Favoris enregistrés dans le navigateur (`localStorage`). On ne stocke que le strict nécessaire :
 * un identifiant et un nom, de quoi rouvrir la page voulue ; l'état en direct est redemandé à l'API.
 */

/** Un lieu, un arrêt ou une gare. Pour un arrêt, `id` est la zone d'arrêts (`stop_area:IDFM:…`). */
export interface FavoriLieu {
  id: string;
  name: string;
  /** `stop_area`, `address`, `poi`… (voir `placeTypeLabel`). */
  embedded_type: string;
}

/** Un trajet : un départ et une arrivée (l'heure n'est pas gardée, on repart « maintenant »). */
export interface FavoriTrajet {
  id: string;
  from: string;
  fromLabel: string;
  to: string;
  toLabel: string;
}

export interface FavorisStockes {
  lieux: FavoriLieu[];
  trajets: FavoriTrajet[];
}

/** Identifiant d'un trajet : le même départ et la même arrivée donnent toujours le même favori. */
export function trajetId(from: string, to: string): string {
  return `${from}>${to}`;
}

function enObjet(valeur: unknown): Record<string, unknown> | null {
  return valeur && typeof valeur === 'object' ? (valeur as Record<string, unknown>) : null;
}

function estTexte(valeur: unknown): valeur is string {
  return typeof valeur === 'string' && valeur.length > 0;
}

function enLieu(valeur: unknown): FavoriLieu | null {
  const objet = enObjet(valeur);
  if (objet && estTexte(objet['id']) && estTexte(objet['name']) && estTexte(objet['embedded_type'])) {
    return { id: objet['id'], name: objet['name'], embedded_type: objet['embedded_type'] };
  }
  return null;
}

function enTrajet(valeur: unknown): FavoriTrajet | null {
  const objet = enObjet(valeur);
  if (
    objet &&
    estTexte(objet['from']) &&
    estTexte(objet['fromLabel']) &&
    estTexte(objet['to']) &&
    estTexte(objet['toLabel'])
  ) {
    const { from, fromLabel, to, toLabel } = objet as Record<string, string>;
    return { id: trajetId(from, to), from, fromLabel, to, toLabel };
  }
  return null;
}

function garder<T>(liste: unknown, convertir: (valeur: unknown) => T | null): T[] {
  return Array.isArray(liste) ? liste.map(convertir).filter((element): element is T => element !== null) : [];
}

/**
 * Relit ce qui est stocké. Le contenu du `localStorage` peut être vide, abîmé ou modifié à la main :
 * on écarte tout ce qui n'a pas la bonne forme plutôt que de faire planter la page.
 */
export function lireFavoris(brut: string | null): FavorisStockes {
  if (!brut) {
    return { lieux: [], trajets: [] };
  }
  try {
    const donnees = enObjet(JSON.parse(brut));
    return {
      lieux: garder(donnees?.['lieux'], enLieu),
      trajets: garder(donnees?.['trajets'], enTrajet),
    };
  } catch {
    return { lieux: [], trajets: [] };
  }
}
