# Projet Angular — Se déplacer en Île-de-France

Application web **Angular** qui s'appuie sur les API d'[Île-de-France Mobilités (PRIM)](https://prim.iledefrance-mobilites.fr) pour aider à se déplacer en Île-de-France : chercher un lieu, calculer un itinéraire, consulter les prochains passages en temps réel, suivre le trafic et garder ses favoris.

Projet de groupe du cours d'Angular (v1 présentée en démo le 02/12/2026), réalisé par **Zoléni Kokolo Zassi** et **Aliou Diallo**.

> **État d'avancement** : les **5 fonctionnalités principales** ci-dessous sont implémentées (Angular 22, SCSS maison, Leaflet, API PRIM) et couvertes par des tests unitaires (Vitest).

## Fonctionnalités

Chaque fonctionnalité repose sur un appel d'API, comme l'exige le sujet.

| # | Fonctionnalité | API PRIM |
|---|---|---|
| 1 | **Recherche de lieux** : autocomplétion d'adresses, d'arrêts et de gares, carte Leaflet et bouton « Y aller depuis ma position » | Calculateur IDFM v2 (`/places`) |
| 2 | **Calcul d'itinéraire** : départ → arrivée, date et heure, étapes, durée, correspondances et empreinte CO₂ comparée à la voiture | Calculateur IDFM v2 (`/journeys`) |
| 3 | **Prochains passages** : horaires en temps réel sur un arrêt, filtres par mode et actualisation automatique (30 s) | Prochains passages (SIRI Lite) + Calculateur (`/lines`) |
| 4 | **Infos trafic** : perturbations en cours par mode (Métro, RER, Tramway, Train) avec pastilles officielles et niveau de gravité | Messages Info Trafic v2 (`/line_reports`) |
| 5 | **Favoris** : lieux, arrêts (`stop_area`) et trajets enregistrés dans `localStorage`, actualisés en direct (SIRI + bascule horaires prévus et `/journeys`) | Prochains passages + Calculateur IDFM v2 |

**Angle distinctif** : plutôt qu'un calculateur de plus, l'application vise à « se déplacer mieux » en affichant l'empreinte CO₂ de chaque trajet comparée à la voiture. D'autres pistes (accessibilité et pannes d'ascenseurs) sont documentées dans [docs/NOTES.md](docs/NOTES.md).

## Stack technique

- [Angular](https://angular.dev) 22 (composants, routing, services, `HttpClient`, formulaires réactifs, signals)
- [RxJS](https://rxjs.dev) (`debounceTime`, `switchMap`, `shareReplay`, rafraîchissement périodique)
- SCSS pur, fait maison (variables et mixins dans `src/styles/`), sans Bootstrap ni Angular Material : aucun template prêt à l'emploi
- [Leaflet](https://leafletjs.com) (licence BSD-2) pour la carte, avec les fonds de carte [OpenStreetMap](https://www.openstreetmap.org/copyright) (© les contributeurs d'OpenStreetMap)
- [Vitest](https://vitest.dev) + jsdom pour les tests unitaires
- Prettier pour le formatage

## Prérequis

- [Node.js](https://nodejs.org) (version LTS récente) et npm 11
- Un compte [PRIM](https://prim.iledefrance-mobilites.fr) et un **jeton d'authentification** (voir ci-dessous)

## Installation

```bash
git clone https://github.com/mdaliou7/projet-za_mobilites-zoleni-aliou.git
cd projet-za_mobilites-zoleni-aliou
npm install
```

### Clé API PRIM

1. Créer un compte sur [prim.iledefrance-mobilites.fr](https://prim.iledefrance-mobilites.fr).
2. Aller dans **Mes jetons d'authentification** → onglet API → **Générer mon jeton**. Il n'est visible en entier qu'**une seule fois** : le copier immédiatement.
3. Copier `.env.example` en `.env` et y renseigner le jeton :

   ```bash
   cp .env.example .env
   ```

   ```env
   PRIM_API_KEY = "votre-jeton"
   ```

Le jeton s'envoie dans l'en-tête HTTP `apiKey` de chaque requête, via un intercepteur HTTP. Un seul jeton sert pour toutes les API.

> ⚠️ **Ne jamais commiter `.env`** (il est ignoré par git). Comme l'application tourne dans le navigateur, la clé y reste visible : c'est acceptable pour un projet de cours, pas pour de la production.

## Lancer le projet

```bash
npm start
```

Ouvrir ensuite [http://localhost:4200](http://localhost:4200). L'application se recharge automatiquement à chaque modification des sources.

| Commande | Effet |
|---|---|
| `npm start` | Serveur de développement (`ng serve`) |
| `npm run build` | Build de production dans `dist/` |
| `npm run watch` | Build en continu, configuration de développement |
| `npm test` | Tests unitaires (Vitest) |

## Notes sur les API PRIM

- **Quotas** : 1 000 requêtes par jour et 5 par seconde, par API. Le code doit donc limiter les appels : autocomplétion avec `debounceTime` et minimum 3 caractères, cache des réponses, rafraîchissement des prochains passages toutes les 30 à 60 s.
- **CORS** : testé avec une vraie clé depuis `http://localhost:4200`, les trois API répondent 200 sans proxy.
- **Identifiants** : le Calculateur utilise des identifiants `IDFM:xxxxx`, les Prochains passages des identifiants `STIF:StopArea:SP:xxxxx:`. Ils sont différents. Pour les favoris, on stocke la zone d'arrêts (`stop_area`) plutôt que le point d'arrêt, dont l'identifiant change chaque jour pour les bus.
- **Temps réel** : disponible sur une partie seulement du réseau, voir le jeu de données « Périmètre des données temps réel disponibles ».

Le détail de ces vérifications se trouve dans [docs/NOTES.md](docs/NOTES.md) et [docs/PRIM-API-infos.md](docs/PRIM-API-infos.md).

## Structure du dépôt

```
.
├── src/                 Code de l'application Angular (détail ci-dessous)
├── public/              Fichiers statiques : logo (symbole « ZA » seul), favicon et icônes
├── scripts/             generate-env.mjs : génère environment.ts depuis .env
├── docs/                NOTES.md (cadrage, quotas, CORS, démo), PRIM-API-infos.md (catalogue
│                        des API et jeux de données PRIM), Projet.pdf (sujet),
│                        branding/ (logo d'origine et script qui fabrique le logo et les icônes)
├── ROADMAP.md           Feuille de route : avancement, backlog, décisions, démo
└── angular.json         Configuration Angular CLI
```

## Architecture de l'application

```
src/
├── styles.scss · styles/        SCSS maison : _variables.scss, _mixins.scss
├── environments/                environment.ts (généré depuis .env, ignoré par git)
└── app/
    ├── app.ts · app.config.ts · app.routes.ts    coquille, configuration, routes
    ├── services/        TOUS les services (@Service), un fichier par domaine :
    │                    lieux-api, itineraire-api, horaires-api, lignes-api (nom et couleur des lignes
    │                    d'un arrêt), trafic-api, favoris-store (signals + localStorage), prim-usage,
    │                    geolocalisation (position de l'utilisateur, avec son accord)
    ├── interceptors/    prim-api-key (ajoute l'en-tête apiKey), prim-error (erreurs → PrimApiError)
    ├── models/          interfaces des réponses, un fichier par domaine (+ erreur commune)
    ├── config/          URLs PRIM, jeton, nom de l'appli, liens de navigation
    ├── layout/          header, footer, bottom-nav (barre d'onglets sur mobile)
    ├── pages/           un composant par route, chargé à la demande (lazy loading)
    │                    accueil, lieux, itineraire, horaires, trafic, favoris, page404
    └── components/      composants réutilisables
                         lieux-recherche (champ avec autocomplétion : départ, arrivée, favoris…)
                         trajet-detail (un trajet : résumé, étapes, CO₂) · line-badge (pastille de ligne)
                         carte-lieu (carte Leaflet / OpenStreetMap d'un lieu, chargée à la demande)
```

Règles de dépendances :

- `models/` et `config/` n'importent rien ;
- `services/` utilise `models/` et `config/`, jamais un composant ;
- `components/` peut injecter un service ;
- `pages/` assemble `components/`, `services/` et `models/`.

Flux des données : `page → service (HttpClient) → intercepteurs → API PRIM`. Une page n'appelle jamais `HttpClient` directement, et les erreurs HTTP arrivent sous la forme unique `PrimApiError`.

| URL | Page |
|---|---|
| `/accueil` | accueil (`/` y redirige) |
| `/lieux` · `/itineraire` | recherche de lieux, carte et « Y aller » · calcul d'itinéraire (`?from=…&to=…&datetime=…`, partageable par lien) |
| `/horaires` · `/horaires/:stopAreaId` | prochains passages d'un arrêt en temps réel (`?label=…` : nom affiché), actualisés toutes les 30 s |
| `/trafic` · `/trafic/:lineId` | infos trafic par mode (Métro, RER, Tramway, Train) avec gravité et titre des perturbations |
| `/favoris` | lieux, arrêts et trajets favoris (`localStorage`) avec actualisation directe via l'API |
| autre URL | `page404` |

> Après une modification de `angular.json`, relancer `npm start` : le serveur de développement ne la relit pas.

## Organisation

- Dépôt et projet nommés `projet-nomduprojet-prénom1-prénom2`, comme demandé dans le sujet.
- Travail sur des branches avec merge requests, aucun commit direct sur `main`.
- **Rendu** : 01/12/2026 à 23h59. **Démo** : 02/12/2026, 15 minutes, sans code.
- **Feuille de route** : [ROADMAP.md](ROADMAP.md) (avancement, backlog par fonctionnalité, décisions à prendre, démo).

## Licence

Distribué sous licence [MIT](LICENSE).

Les données restent soumises aux licences de leurs producteurs (Île-de-France Mobilités, licence Mobilité / ODbL pour les prochains passages). Ce projet n'est pas affilié à Île-de-France Mobilités.
