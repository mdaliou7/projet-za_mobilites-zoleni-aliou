# Cahier des Charges — Application de Transport en Commun

**Projet :** ZA Mobilités  
**Auteurs :** Aliou Diallo, Zoléni Kokolo Zassi  
**Formation :** M1 MIAGE — Paris 1 Panthéon-Sorbonne  
**Date de rédaction :** 28 Octobre 2026 (mis à jour le 1er Décembre 2026)  
**Version :** 2.0

---

## 1. Présentation du Projet

### 1.1 Contexte

Dans le cadre du cours d'Informatique (INF1) en M1 MIAGE à l'Université Paris 1 Panthéon-Sorbonne, nous réalisons une application web sur le thème des transports en commun en Île-de-France. Ce projet a pour **objectif principal d'apprendre à utiliser Angular**, ainsi que les bonnes pratiques de développement web en binôme (versioning Git, tests unitaires, documentation).

### 1.2 Objectif pédagogique

- Découvrir et pratiquer le framework **Angular 22** (composants standalone, signals, services, intercepteurs, routeur, formulaires réactifs)
- Consommer des **API externes réelles** (données de transport Île-de-France Mobilités — PRIM)
- Travailler en binôme avec **Git / GitHub** (branches, commits, pull requests)
- Produire une documentation de projet claire et à jour

### 1.3 Objectifs SMART

| Critère | Objectif |
|---------|----------|
| **S**pécifique | Développer une application web Angular permettant de rechercher des lieux, calculer des itinéraires, consulter les prochains passages, suivre l'info trafic et enregistrer des favoris en Île-de-France |
| **M**esurable | Implémenter les 5 fonctionnalités retenues avec des appels d'API réels et une suite de tests unitaires verte |
| **A**tteignable | Réalisé par un binôme d'étudiants M1 en utilisant Angular 22, les API PRIM et la cartographie Leaflet / OpenStreetMap |
| **R**éaliste | Application centrée sur la qualité de réalisation et l'apprentissage d'Angular, sans backend dédié |
| **T**emporel | Projet finalisé pour le rendu du 01/12/2026 et présenté en démonstration le 02/12/2026 |

### 1.4 Public cible

Usagers des transports en commun franciliens souhaitant planifier un trajet, consulter les horaires en temps réel, vérifier l'état du trafic et retrouver rapidement leurs arrêts et trajets favoris.

---

## 2. Fonctionnalités

Les fonctionnalités retenues sont listées dans [`docs/fonctionnalites.md`](fonctionnalites.md). Chacune s'appuie sur au moins une API PRIM.

### 2.1 Recherche de lieu et arrêt

L'utilisateur recherche une adresse, un arrêt ou une gare grâce à une **autocomplétion** (avec délai anti-rebond `debounceTime` et cache local), visualise le lieu sur une **carte Leaflet / OpenStreetMap**, et peut lancer un itinéraire (« Y aller depuis ma position » ou « Choisir mon départ ») ou consulter les prochains passages d'un arrêt.

### 2.2 Calcul d'itinéraire

L'utilisateur choisit un départ, une arrivée et éventuellement une date/heure. L'application affiche les trajets proposés avec la durée, le nombre de correspondances, le détail des étapes, les pastilles officielles des lignes et **l'empreinte CO₂ comparée à la voiture** (angle distinctif « se déplacer mieux »).

### 2.3 Info trafic

L'application affiche les **perturbations en cours** par mode de transport (**Métro, RER, Tramway, Train**), avec les pastilles officielles des lignes, le niveau de gravité (interrompu, perturbé, information, normal), un tri par gravité et le titre de la perturbation.

### 2.4 Prochains passages

L'utilisateur sélectionne un arrêt et consulte les **prochains passages en temps réel** (SIRI Lite), filtrables par mode de transport, avec les pastilles et couleurs des lignes, la gestion des retards/suppressions et une **actualisation automatique toutes les 30 s** (mise en pause quand l'onglet est caché pour respecter le quota).

### 2.5 Favoris (lieux, arrêts et trajets)

L'utilisateur peut enregistrer en un clic (**⭐**) ses lieux, arrêts (`stop_area`) et trajets dans le navigateur (`localStorage`, sans compte ni backend). Sur la page `/favoris`, il retrouve sa liste, peut la modifier et **actualiser en direct** le prochain passage de ses arrêts (temps réel SIRI avec bascule sur les horaires prévus Navitia) et le prochain départ de ses trajets via les API PRIM.

> **Choix d'architecture :** l'idée initiale de *compte personnel* a été écartée (sans backend, un compte ne ferait aucun appel API) au profit des favoris locaux enrichis en temps réel par les API PRIM.

---

## 3. Spécifications Techniques

### 3.1 Technologies utilisées

| Composant         | Technologie                                      |
|-------------------|--------------------------------------------------|
| Framework front   | Angular 22 (standalone, signals, lazy loading)   |
| Langage           | TypeScript 6 + RxJS                              |
| UI / Styles       | SCSS maison (`src/styles/_variables.scss`, `_mixins.scss`), aucun template prêt à l'emploi |
| Cartographie      | Leaflet + fonds de carte OpenStreetMap           |
| Tests unitaires   | Vitest + jsdom                                   |
| Gestionnaire pkg  | npm                                              |
| Versioning        | GitHub                                           |
| Formatage code    | Prettier                                         |

### 3.2 Appel d'API, authentification et CORS

L'application communique directement avec les API **PRIM (Île-de-France Mobilités)** :

- Les API PRIM répondent nativement avec les en-têtes **CORS** depuis `http://localhost:4200`, sans proxy.
- La clé API (`PRIM_API_KEY` stockée dans `.env`, ignoré par Git) est injectée automatiquement dans l'en-tête HTTP `apiKey` par un intercepteur (`prim-api-key.interceptor.ts`), et les erreurs HTTP sont traduites en `PrimApiError` par `prim-error.interceptor.ts`.
- Les quotas PRIM (1 000 requêtes/jour/API) sont respectés grâce au cache, au `debounceTime` et au plafonnement des actualisations automatiques.

### 3.3 API externes utilisées

- **PRIM — Calculateur IDFM v2 (Navitia)** : recherche de lieux (`/places`), calcul d'itinéraire et CO₂ (`/journeys`), lignes d'un arrêt (`/stop_areas/{id}/lines`) et horaires prévus (`/stop_areas/{id}/departures`)
- **PRIM — Messages Info Trafic v2** : perturbations par mode ou par ligne (`/line_reports`)
- **PRIM — Prochains passages (SIRI Lite)** : horaires temps réel à un arrêt (`/stop-monitoring`)
- **OpenStreetMap** : tuiles cartographiques affichées via Leaflet

### 3.4 Architecture Angular

L'application suit une séparation claire par responsabilités :

- **Pages (`pages/`)** : un composant par route, chargé en *lazy loading* (`accueil`, `lieux`, `itineraire`, `horaires`, `trafic`, `favoris`, `page404`)
- **Composants réutilisables (`components/` et `layout/`)** : `lieux-recherche`, `carte-lieu`, `line-badge`, `trajet-detail`, `header`, `footer`, `bottom-nav`
- **Services (`services/`)** : appels API (`lieux-api`, `itineraire-api`, `horaires-api`, `lignes-api`, `trafic-api`), état local (`favoris-store`), géolocalisation et suivi du quota (`prim-usage`)
- **Intercepteurs (`interceptors/`)** : authentification par clé API et normalisation des erreurs
- **Modèles (`models/`)** : interfaces TypeScript et fonctions utilitaires pures, un fichier par domaine

---

## 4. Organisation et Notation

Conformément au sujet du cours :

- Projet réalisé **en binôme** (Zoléni Kokolo Zassi & Aliou Diallo)
- Code hébergé sur **GitHub** (`projet-za_mobilites-zoleni-aliou`), travail sur branches avec Pull Requests vers `main`
- **Démonstration live** de 15 minutes maximum, sans montrer de code (02/12/2026)
- **Documentation** à jour (`README.md`, `docs/cahier_de_charges.md`, `docs/fonctionnalites.md`, `ROADMAP.md`)

---

## 5. Livrables

| Livrable                     | Description                                         |
|------------------------------|-----------------------------------------------------|
| Code source (GitHub)         | Dépôt versionné, propre, testé et fonctionnel       |
| `README.md`                  | Instructions d'installation, lancement et architecture |
| `docs/cahier_de_charges.md`  | Ce document                                         |
| `docs/fonctionnalites.md`    | Liste synthétique des fonctionnalités               |
| Démonstration live           | Présentation du projet en fonctionnement            |

---

## 6. Glossaire

| Terme          | Définition                                                                 |
|----------------|----------------------------------------------------------------------------|
| Angular        | Framework TypeScript open-source (Google) pour créer des SPA               |
| Composant      | Brique de base d'une app Angular (HTML + TypeScript + SCSS)                |
| Signal         | Valeur réactive Angular dont les changements mettent à jour la vue         |
| Service        | Classe Angular partagée qui encapsule les appels API ou l'état             |
| Intercepteur   | Fonction qui transforme automatiquement les requêtes ou erreurs HTTP       |
| CORS           | Mécanisme de sécurité du navigateur encadrant les appels entre origines    |
| PRIM           | Plateforme régionale d'information pour la mobilité (Île-de-France Mobilités) |
| SPA            | Single Page Application — navigation entre vues sans rechargement complet  |

---

*Document rédigé dans le cadre du cours INF1 — Université Paris 1 Panthéon-Sorbonne.*
