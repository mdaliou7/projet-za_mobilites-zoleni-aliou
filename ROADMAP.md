# Feuille de route — ZA Mobilités

> Écrite le 2026-10-30. **À mettre à jour à chaque merge** : cocher ce qui est fait, ajouter ce qu'on découvre.
> Qui : **Z** = Zoléni (`sikoso774`) · **A** = Aliou (`mdaliou7`). Les attributions marquées *(proposé)* sont à confirmer entre vous.

## Les dates qui comptent

| Date | Jalon |
|---|---|
| **Sam. 22/11** | Gel des fonctionnalités : on ne démarre plus rien de nouveau |
| **Sam. 28/11** | Version finale prête, relecture croisée faite |
| **Lun. 30/11** | PR finale vers `main` mergée : **`main` doit contenir le livrable** |
| **Mar. 01/12, 23h59** | **Rendu** (code sur GitHub) |
| **Mer. 02/12** | **Démo** : 15 min maximum, fonctionnelle, **sans montrer de code**, interruptible par la classe |

Notation : projet coef 2, démo coef 1. Le sujet préfère **peu de fonctionnalités bien finies** à beaucoup de bâclées.

## Où on en est (01/12 — rendu ce soir à 23h59)

**Fait**
- [x] Projet Angular 22, dépôt, README, licence, cahier des charges (`docs/`, sur `main`)
- [x] Accès PRIM validé : clé, quotas (1 000 requêtes/jour/API), CORS sans proxy
- [x] Architecture : `services/`, `interceptors/`, `models/`, `config/`, `layout/`, `pages/` (lazy loading), `page404`, SCSS maison
- [x] Intercepteurs : clé `apiKey` + erreurs en `PrimApiError`
- [x] **Recherche de lieux** avec autocomplétion (`components/lieux-recherche`, cache dans `LieuxApi`) — #17
- [x] **Page Lieux : carte et « Y aller »** : carte Leaflet / OpenStreetMap du lieu choisi (`components/carte-lieu`), bouton « Y aller depuis ma position » (géolocalisation avec accord) qui ouvre l'itinéraire déjà calculé, et « Choisir mon départ »
- [x] Bac à sable `/dev` : lieux, itinéraire, trafic, prochains passages répondent
- [x] Docs : `NOTES.md`, `PRIM-API-infos.md`, note Obsidian
- [x] **Itinéraire** (`/itineraire`, `components/trajet-detail`, `components/line-badge`) avec empreinte CO₂ — #19
- [x] **Identité visuelle** : logo « ZA » (sans le mot « Mobilités ») dans l'en-tête, favicon et icônes ; image d'origine et script de fabrication dans `docs/branding/`
- [x] **Prochains passages** (`/horaires/:stopAreaId`, `LignesApi`, bouton sur la page Lieux) : une carte par ligne et par sens avec pastille colorée, « dans X min », retards, filtres par mode, actualisation automatique toutes les 30 s *(branche `feature/prochains-passages`)* — #25

**Reste à faire** : **infos trafic (écran, #22 : toujours un squelette)**, **favoris (#26 : squelette)**, finitions, démo. Le gel des fonctionnalités du 22/11 est dépassé : le rendu est le **01/12 à 23h59**, la démo le 02/12.

## Les 5 fonctionnalités (le sujet en exige 5 minimum)

Chacune doit **faire un appel API** et être **validée par le prof**.

| # | Fonctionnalité | API | Qui | État |
|---|---|---|---|---|
| 1 | Recherche de lieux (carte, « Y aller ») | Calculateur `/places` | Z | ✅ fait |
| 2 | Calcul d'itinéraire | Calculateur `/journeys` | Z | ✅ fait |
| 3 | Prochains passages | Prochains passages `/stop-monitoring` + Calculateur `/stop_areas/{id}/lines` | Z | ✅ fait (à merger) |
| 4 | Infos trafic | Messages Info Trafic `/line_reports` | **A** (#16) | en cours |
| 5 | Favoris | les trois précédentes, via rafraîchissement | Z + A *(proposé)* | à faire |

> ⚠️ Le cahier des charges parle de « 4 des 6 fonctionnalités », le sujet de **5 minimum** : viser les 5 ci-dessus. Le compte personnel n'en fait pas partie (voir « Décisions »).

## Backlog détaillé

### 2. Itinéraire — *Z* ✅
- [x] Page `/itineraire` : formulaire réactif avec **deux** `lieux-recherche` (départ, arrivée) + date et heure, bouton « Partir maintenant »
- [x] Validation : départ et arrivée choisis, et différents
- [x] Helper de date au format Navitia `AAAAMMJJTHHMMSS` + tests ; **fuseau vérifié : les heures sont en heure de Paris**
- [x] Résultats : liste des trajets (heures, durée, correspondances) puis détail des étapes (marche, ligne, direction)
- [x] Composant `components/line-badge` : pastille de ligne colorée (réutilisée par horaires et trafic)
- [x] États chargement / erreur / aucun trajet ; URL partageable (`?from=…&to=…&datetime=…`)
- [x] Tests (service, composants, page) et vérification en réel avec l'API
- [x] **Empreinte CO₂** de chaque trajet, avec la voiture pour comparer (donnée fournie par `/journeys`)
- [ ] *Plus tard, si le temps le permet :* bouton pour inverser départ et arrivée, « arriver avant », trajet accessible (ascenseurs)

### 3. Prochains passages — *Z* ✅
- [x] **Vraie réponse SIRI relevée** (Meaux, Châtelet) et types ajustés dans `horaires.models.ts`
- [x] Correspondance d'identifiants vérifiée : `stop_area:IDFM:71264` → `STIF:StopArea:SP:71264:`
- [x] Page `/horaires/:stopAreaId?label=…` : recherche limitée aux **arrêts** (`type[]=stop_area`), URL qui pilote le chargement
- [x] Une carte par ligne et par sens : pastille colorée (via `LignesApi`), destination, 3 prochains passages (« dans X min » et heure de Paris), retard, supprimé ; filtre par mode
- [x] Actualisation toutes les **30 s**, **en pause quand l'onglet est caché**, **arrêtée au bout de 10 min** (bouton « Reprendre ») pour protéger le quota ; « Actualiser » à la demande
- [x] Arrêt sans temps réel : message clair (réponse vide, pas une erreur) ; une actualisation ratée garde les passages affichés
- [x] Bouton « Prochains passages » sur la page Lieux (arrêts seulement)
- [x] Tests (modèles, services, page avec minuteries simulées) et vérification en réel
- [ ] *Plus tard, si le temps le permet :* « Afficher plus » (Châtelet : 29 cartes, Meaux : 34), prochains passages depuis une étape d'itinéraire

### 4. Infos trafic — *A (#16)*
- [ ] Page `/trafic` : lignes par mode (métro, RER, tramway, train…) avec pastille d'état comme l'appli IDFM (bloquante, perturbée, info, travaux)
- [ ] Détail d'une ligne `/trafic/:lineId` : messages (HTML via `[innerHTML]`, Angular le nettoie)
- [ ] Confirmer les identifiants de mode RER et tramway (`physical_mode:…`) à partir de la réponse
- [ ] Pannes d'ascenseur par station (`isElevatorOutage` existe déjà dans `trafic.models.ts`)
- [ ] Partir de la branche `zoleni` (la structure a changé) ; ne pas passer par l'ancien `PrimApiService`

### 5. Favoris — *Z + A (proposé)*
- [ ] `services/favoris-store.ts` : signals + `localStorage` (`effect`), lieux et arrêts d'abord, trajets ensuite
- [ ] Bouton ⭐ sur les résultats de lieux, d'arrêts et d'itinéraires
- [ ] Page `/favoris` : liste, suppression, et **rafraîchissement via l'API** (prochains passages, trafic) en respectant le quota
- [ ] Stocker le `stop_area`, **pas** le `stop_point` (les identifiants de bus changent chaque jour)

### Notre angle distinctif
IDFM et Citymapper font déjà itinéraires et horaires. On se démarque par « se déplacer mieux » :
- [x] **B — Empreinte CO₂** d'un trajet : **fait**, l'API `/journeys` la renvoie directement (par trajet, et pour la voiture en comparaison)
- [ ] **A — Trajet accessible** : sur un itinéraire, signaler les pannes d'ascenseur des stations traversées (croise trafic + itinéraire). *Données déjà disponibles dans l'API trafic ; à faire si le temps le permet, une fois le trafic et les horaires terminés.*

### Finitions (semaine du 23/11)
- [ ] Design cohérent sur toutes les pages, responsive vérifié sur mobile
- [ ] États vides, chargement et erreur partout ; accessibilité clavier
- [ ] **Retirer `/dev`** (route et dossier `pages/dev-api`) et `src/app/json/` s'il traîne
- [ ] README (fonctionnalités, captures) et cahier des charges mis à jour
- [ ] `npm test` et `npm run build` verts ; relecture croisée du code

## Décisions à prendre

| # | Question | Ce qu'on sait | Proposition |
|---|---|---|---|
| 1 | Les 5 fonctionnalités sont-elles **validées par le prof** ? Et le listing de tâches ? | Exigé par le sujet | Lui envoyer la liste ci-dessus et le tableau GitHub Projects cette semaine |
| 2 | **Compte personnel** : dedans ou dehors ? | Sans backend, un « compte » ne ferait aucun appel API, donc ne compterait pas comme fonctionnalité | Dehors : favoris locaux (`localStorage`). À reprendre seulement s'il reste du temps |
| 3 | ~~**Fuseau horaire** de `datetime` dans `/journeys`~~ | **Résolu le 30/10** : `datetime=…T140000` donne des départs à 14h10 ; les heures d'un trajet sont en **heure de Paris**. Seul le contexte des réponses d'erreur est en UTC | Rien à faire |
| 4 | ~~Angle distinctif : A (ascenseurs) ou B (CO₂) ?~~ | **B est fait** (l'API fournit le CO₂). A reste possible | A seulement s'il reste du temps |
| 5 | Mettre à jour `docs/` sur `main` | Il mentionne Bootstrap/Material, « 4 des 6 fonctionnalités », Nominatim et cors-anywhere, devenus faux | Corriger lors de la PR finale |
| 6 | Qui branche sur quoi ? | `main` a 6 commits que `zoleni` n'a pas (dossier `docs/`) ; la fusion est propre | Voir « Méthode de travail » |

## Méthode de travail

- **Branches** : on développe sur `zoleni`. Jamais de commit direct sur `main`. Aliou part de `zoleni` pour le trafic.
- **Avant chaque push** : `npm test -- --no-watch` et `npm run build` passent.
- **Commits** : en français, à l'impératif, une idée par commit.
- **Ne jamais commiter** `.env` ni `src/environments/environment.ts` (ils contiennent la clé API).
- **Où ranger quoi** : voir « Architecture » dans le [README](README.md) (services dans `services/`, une page par route dans `pages/`, composants réutilisables dans `components/`).
- **Relancer `npm start`** après toute modification de `angular.json`.
- **PR vers `main`** : on n'en ouvre pas avant d'avoir de quoi présenter, mais **au plus tard le 30/11**. La fusion avec `main` ne pose pas de conflit.

## Pièges connus

| Sujet | À retenir |
|---|---|
| Quota | 1 000 requêtes par jour et par API : délai de frappe, cache, pas de requête en boucle. **Garder du quota pour le jour de la démo** |
| Identifiants | Le Calculateur (`stop_area:IDFM:…`) et Prochains passages (`STIF:StopArea:SP:…:`) n'utilisent pas les mêmes |
| Temps réel | Disponible sur une partie du réseau seulement : choisir à l'avance des arrêts qui marchent |
| Info trafic | Sans filtre, l'API renvoie surtout des bus : filtrer par mode (`physicalMode`). Le tableau `disruptions` concerne la page entière, pas chaque ligne |
| Adresses | L'identifiant d'une adresse est directement `longitude;latitude`, utilisable tel quel dans `/journeys` |
| Itinéraire | « Aucun trajet » arrive en **erreur HTTP 404** (`error.id = no_solution`) : `ItineraireApi` en fait une liste vide. Les étapes ont 5 types : `street_network`, `crow_fly` (marche depuis/vers un arrêt), `public_transport`, `transfer`, `waiting` |
| Heures | Les heures d'un trajet sont en heure de Paris : on les affiche en découpant le texte, **sans conversion** de fuseau |
| Formulaires | Un `FormGroup` n'est pas un signal : dériver l'affichage d'un signal (`toSignal(form.valueChanges)`), sinon l'écran ne se met à jour qu'avec zone.js |
| Prochains passages | Heures en **UTC** (`…Z`), contrairement à `/journeys` : conversion avec `Intl` (`Europe/Paris`). La liste n'est **pas triée** et contient parfois des passages déjà passés. `LineRef` = `STIF:Line::C01371:` (↔ `line:IDFM:C01371`) : le nom et la couleur viennent de `/stop_areas/{id}/lines` (testé : marche). Un arrêt sans temps réel renvoie **HTTP 200 avec une liste vide** |
| Quota (horaires) | Une actualisation = 1 requête. 30 s ≈ 120 requêtes/heure : l'actualisation se met en pause quand l'onglet est caché et au bout de 10 min. **Fermer les onglets avant la démo** |
| Coordonnées | `/places` renvoie `lat` et `lon` en **texte**, dans `place[type].coord` (arrêt, lieu d'intérêt, adresse). `placeCoordinates()` les lit |
| Carte | Leaflet + fonds **OpenStreetMap** : la mention « © OpenStreetMap » est obligatoire (déjà affichée), usage léger seulement. Leaflet est chargé à la demande (fichier séparé) ; son CSS est dans `angular.json` (trop lourd pour un composant) |
| Localisation | La position n'est demandée qu'au clic sur « Y aller », avec l'accord du navigateur (HTTPS ou `localhost` obligatoire). Dans l'URL, elle est **arrondie à 4 décimales** (≈ 11 m). Refus géré : message + « Choisir mon départ » |
| Style IDFM | La carte du réseau d'IDFM n'est pas disponible comme fond de carte public : on utilise OpenStreetMap. Piste pour plus tard : tracer les lignes avec le jeu de données « Tracés des lignes » |

## Démo du 02/12 (15 minutes, sans code)

**Fil rouge** : « Je cherche un trajet, je vérifie qu'il est accessible, je regarde les prochains passages, je suis le trafic, je mets en favori. »

- [ ] Scénario écrit minute par minute, répété **au moins 2 fois** en conditions réelles
- [ ] Lieux, arrêts et lignes qui marchent à coup sûr, **testés la veille**
- [ ] Vue mobile montrée (barre d'onglets du bas)
- [ ] Répartition de la parole entre nous deux ; marge pour les questions de la classe
- [ ] **Plan B** si le réseau ou l'API tombe (captures ou données de secours) ; surveiller la page « État des API » de PRIM
- [ ] Ne pas épuiser le quota la veille

## Liens utiles

[README](README.md) · [docs/NOTES.md](docs/NOTES.md) · [docs/PRIM-API-infos.md](docs/PRIM-API-infos.md) · [docs/Projet.pdf](docs/Projet.pdf) · cahier des charges : `docs/cahier_de_charges.md` (sur `main`)
