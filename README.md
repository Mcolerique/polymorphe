# Polymorphe

[![CI](https://github.com/Mcolerique/polymorphe/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/Mcolerique/polymorphe/actions/workflows/ci.yml?query=branch%3Amain)

Gestionnaire de fiches de personnage de jeu de rôle, multi-systèmes et
auto-hébergé.

Polymorphe garde les **choix** du joueur (race, classe, compétences, objets…)
et **recalcule tout le reste** : chaque valeur affichée est le résultat d'un
calcul dont on peut ouvrir le détail, et que l'on peut forcer à la main. La
fiche guide sans bloquer : un choix hors des règles est signalé, jamais refusé.

## Sommaire

- [Fonctionnalités](#fonctionnalités)
- [Systèmes pris en charge](#systèmes-pris-en-charge)
- [Technologies](#technologies)
- [Organisation du dépôt](#organisation-du-dépôt)
- [Installation en développement](#installation-en-développement)
  - [Prérequis](#prérequis)
  - [Lancer l'application](#lancer-lapplication)
  - [Commandes](#commandes)
- [Déploiement avec Docker](#déploiement-avec-docker)
  - [Variables d'environnement de l'API](#variables-denvironnement-de-lapi)
- [Problèmes courants](#problèmes-courants)
- [Contribuer](#contribuer)
- [Licence](#licence)
  - [Licence du contenu](#licence-du-contenu)
- Pour aller plus loin : [architecture](docs/ARCHITECTURE.md),
  [packs de contenu](docs/PACKS.md), [thèmes et apparence](docs/THEMING.md),
  [feuille de route](docs/ROADMAP.md)

## Fonctionnalités

- **Fiches calculées** : modificateurs, compétences, défenses, attaques,
  ressources, avec le détail de chaque calcul et la possibilité de forcer une
  valeur.
- **Annulation** (Ctrl+Z / Ctrl+Maj+Z) et **sauvegarde automatique**, avec
  détection des modifications faites dans un autre onglet.
- **Création guidée** : un assistant par système, étape par étape (race,
  classe, historique, caractéristiques, maîtrises, sorts, équipement… pour
  D&D 5e), le personnage restant modifiable ensuite sur sa fiche.
- **Progression assistée** : montée de niveau pas à pas en D&D 5e, achats en
  points d'amélioration pour Cyberpunk RED, évolutions pour Avatar Legends.
- **Inventaire** : contenants, objets équipés, objets maison créés à la volée
  depuis la fiche puis publiables, et une zone de texte libre pour les
  possessions sans effet.
- **Portrait** : une image par personnage, réduite et rangée dans la fiche.
- **Thèmes** : une ambiance par jeu (grimoire, néon, quatre éléments), en clair
  et en sombre, au choix ou selon le système.
- **Français et anglais** : interface et contenu dans les deux langues, au
  choix en haut à droite.
- **Workshop** : le contenu partagé du groupe (objets, sorts, races, classes, historiques, dons, monstres,
  armes, cyberimplants, livrets, techniques…), avec versions, archivage et
  détection des doublons.
- **Packs de contenu** : import en masse de fichiers JSON gardés hors du dépôt,
  avec vérification préalable et réimport sans doublons.
- **Campagnes** : le MJ partage un lien, les joueurs y inscrivent leurs
  personnages, et le MJ lit leurs fiches en lecture seule.
- **Comptes** : premier compte administrateur, puis inscription ouverte à tous
  (identifiant et mot de passe, e-mail facultatif) ; l'admin peut bannir un
  compte.

## Systèmes pris en charge

| Système                         | Fiche                                                                                         | Contenu fourni                          |
| ------------------------------- | --------------------------------------------------------------------------------------------- | --------------------------------------- |
| **D&D 5e** (édition 2014)       | caractéristiques, compétences, combat, sorts, inventaire, capacités, montée de niveau         | SRD 5.1 (CC-BY 4.0), en anglais et français |
| **Cyberpunk RED**               | CARAC, compétences, PS, Humanité, armures, armes, cyberimplants, PAM, création guidée          | aucun : workshop ou pack local          |
| **Avatar Legends**              | équilibre, fatigue, états, statuts, manœuvres, techniques, particularité, progression          | aucun : workshop ou pack local          |

Le contenu de Cyberpunk RED et d'Avatar Legends est protégé : il n'est jamais
versionné. Chacun le saisit dans le workshop ou l'importe depuis ses propres
fichiers (voir [docs/PACKS.md](docs/PACKS.md)).

## Technologies

| Domaine     | Choix                                                                                   |
| ----------- | --------------------------------------------------------------------------------------- |
| Langage     | TypeScript 6, exécuté directement par Node.js 26 (sans étape de compilation en dev)      |
| Monorepo    | pnpm (espaces de travail)                                                               |
| Front       | React 19, React Router 8 (mode data), Vite 8, Tailwind CSS 4                            |
| API         | Hono, validation Zod 4                                                                  |
| Base        | PostgreSQL 17 en production, PGlite (PostgreSQL embarqué) en développement et en tests  |
| Accès base  | Drizzle ORM et migrations drizzle-kit                                                   |
| Moteurs     | TypeScript pur (aucune dépendance à React), Immer pour les modifications                |
| Qualité     | Vitest, Playwright (tests de bout en bout), ESLint, Prettier                            |
| CI          | Forgejo Actions (copie en GitHub Actions sur le miroir) : lint, tests, types, audit des dépendances et couverture, compilation, bout en bout |
| Déploiement | Docker et Docker Compose, derrière un proxy HTTPS                                       |

## Organisation du dépôt

```
apps/
  api/              serveur Hono : comptes, personnages, workshop, contenu
  web/              application React (pages communes, fiches, workshop)
packages/
  core/             contrat SystemModule, effets, formules, historique d'annulation
  content/          contenu livré (SRD 5.1) et scripts d'import
  systems/
    dnd5e/          moteur D&D 5e
    cpr/            moteur Cyberpunk RED
    avatar/         moteur Avatar Legends
e2e/                tests de bout en bout (Playwright)
deploy/             pile Docker Compose et script de sauvegarde
docs/               architecture et format des packs
```

Chaque système fournit un moteur pur (`compute` calcule la fiche, `reduce`
applique une modification) ; le front ajoute sa fiche et son workshop dans un
registre. Le détail est dans [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Installation en développement

### Prérequis

- **Node.js 26** (version indiquée dans `.node-version`, reconnue par fnm,
  nvm, mise…).
- **pnpm**, dans la version fixée par le champ `packageManager` du
  `package.json` (Corepack n'est plus livré avec Node 26) :

```bash
npm install --global pnpm@12.21.0
```

### Lancer l'application

```bash
git clone <adresse du dépôt> polymorphe
cd polymorphe
pnpm install
pnpm dev
```

`pnpm dev` lance l'API sur le port **3000** et le front sur le port **5173**.
Ouvrez <http://localhost:5173> : au premier lancement, la page `/setup` crée le
compte administrateur. Les autres joueurs créent ensuite leur compte eux-mêmes
depuis la page de connexion.

La base de développement est un PGlite rangé dans `apps/api/.data/` (non
versionné). Rien d'autre à installer : ni PostgreSQL, ni Docker.

### Commandes

À lancer à la racine :

| Commande         | Rôle                                        |
| ---------------- | ------------------------------------------- |
| `pnpm dev`       | API et front en mode développement          |
| `pnpm lint`      | ESLint et vérification du formatage         |
| `pnpm format`    | reformate le code avec Prettier             |
| `pnpm typecheck` | vérifie les types de tous les paquets       |
| `pnpm test`      | lance les tests (Vitest)                    |
| `pnpm coverage`  | tests avec mesure de couverture (rapport dans `coverage/`) |
| `pnpm build`     | compile l'API et le front                   |
| `pnpm e2e`       | tests de bout en bout dans un navigateur (Playwright) |

`pnpm e2e` lance sa propre instance (API sur le port 3200, front sur le port
5200, base vide recréée à chaque fois) : il tourne à côté d'un `pnpm dev`. La
première fois, installez le navigateur des tests :
`pnpm --filter @polymorphe/e2e exec playwright install chromium`.

Commandes ciblées :

| Commande                                         | Rôle                                                     |
| ------------------------------------------------ | -------------------------------------------------------- |
| `pnpm --filter @polymorphe/api db:generate`      | crée une migration après une modification du schéma de base (`apps/api/src/db/schema.ts`) |
| `pnpm --filter @polymorphe/content srd:fetch`    | télécharge les sources du SRD (version figée)            |
| `pnpm --filter @polymorphe/content srd:convert`  | convertit le SRD au format de Polymorphe                 |

## Déploiement avec Docker

Le dossier [`deploy/`](deploy) contient une pile prête à l'emploi : l'image de
l'application (API et front servis par le même processus) et PostgreSQL.

```bash
# Dans le dossier de la pile, sur le serveur
cp <dépôt>/deploy/compose.yaml <dépôt>/deploy/backup.sh .
cp <dépôt>/deploy/.env.example .env      # puis renseigner POSTGRES_PASSWORD
git clone <adresse du dépôt> src          # le code dont l'image est construite
docker compose up -d --build
```

L'application écoute sur `127.0.0.1:3020` : publiez-la derrière un proxy HTTPS
(Caddy, Nginx…). Les migrations de base s'appliquent au démarrage. Pour mettre
à jour : `git -C src pull` puis `docker compose up -d --build`.

**Sauvegarde** : `backup.sh` écrit un export SQL cohérent dans
`./backups/polymorphe.sql`, à lancer avant l'outil de sauvegarde (restic…). La
commande de restauration est en tête du script.

### Variables d'environnement de l'API

| Variable        | Rôle                                                                                       |
| --------------- | ------------------------------------------------------------------------------------------ |
| `PORT`          | port d'écoute (3000 par défaut)                                                            |
| `DATABASE_URL`  | serveur PostgreSQL ; absente, l'API utilise PGlite                                         |
| `PGLITE_DIR`    | dossier de la base PGlite (`.data/pglite` par défaut)                                      |
| `STATIC_DIR`    | dossier du front compilé ; s'il est donné, l'API passe sous `/api` et sert aussi le front  |
| `COOKIE_SECURE` | `true` pour réserver le cookie de session à HTTPS (derrière un proxy)                      |

## Problèmes courants

**Page blanche, et dans la console : « does not provide an export named … »**
Le cache de Vite garde l'ancienne version d'un paquet partagé (`packages/…`).
Arrêtez `pnpm dev` et relancez-le.

**« La base … est déjà ouverte par le processus … »**
PGlite ne supporte qu'un seul processus à la fois. Une autre instance de l'API
tourne encore (autre terminal, `pnpm dev` resté ouvert) : arrêtez-la. Si aucun
processus ne tourne, le verrou périmé est ignoré au démarrage suivant.

**`EADDRINUSE` sur le port 3000 ou 5173**
Une autre instance occupe le port. Arrêtez-la, ou changez le port (`PORT` pour
l'API).

**La base de développement ne s'ouvre plus après un arrêt brutal**
L'API ferme PGlite proprement sur Ctrl+C ; un arrêt forcé (`kill -9`, coupure)
peut l'abîmer. En dernier recours, supprimez `apps/api/.data/` (les données de
développement sont perdues) et refaites `/setup`.

**Le contenu du SRD régénéré n'apparaît pas**
`node --watch` ne surveille que le code importé, pas les fichiers JSON : après
`srd:convert`, redémarrez l'API. Le contenu est resynchronisé au démarrage dès
qu'il a changé.

**Toutes les pages renvoient vers `/setup` ou `/login`**
Sur une base vide, le compte administrateur reste à créer (`/setup`). Sinon, la
session a expiré (30 jours sans visite) : reconnectez-vous.

**En production, on ne reste pas connecté**
Le cookie de session est `Secure` derrière HTTPS. Vérifiez que le proxy
transmet `X-Forwarded-Proto: https`, ou fixez `COOKIE_SECURE=true`, et accédez
à l'application en HTTPS.

**« Trop de tentatives. Réessayez dans un quart d'heure. »**
La connexion est limitée à 5 essais par quart d'heure et par adresse.

**La CI échoue à l'étape `quality` sur une faille « high » sans correctif**
L'audit bloque dès une faille « high ». Si elle ne touche que les outils de
développement et qu'aucune version corrigée n'existe, ajoutez son identifiant
GHSA à `auditConfig.ignoreGhsas` dans `pnpm-workspace.yaml`, avec la raison en
commentaire, et retirez-le dès qu'un correctif sort.

**La CI échoue à l'étape `quality` sur la couverture du code**
La couverture des tests unitaires est passée sous un seuil fixé dans
`vitest.config.ts` : un seuil global et un par zone (moteurs et paquets
partagés, API, front). Le message d'erreur nomme la zone en cause. Lancez `pnpm coverage` puis ouvrez
`coverage/index.html` (ou téléchargez l'artefact `couverture` de l'exécution)
pour voir le code non testé, et ajoutez les tests manquants. Quand la
couverture progresse, relevez les seuils.

**Erreur de migration après avoir modifié `schema.ts`**
Générez la migration (`pnpm --filter @polymorphe/api db:generate`) et
versionnez le fichier créé dans `apps/api/drizzle/`.

## Contribuer

- `main` reçoit les merge requests ; `prod` est la version stable, taguée à
  chaque mise en production (`v0.1.0`). Les deux sont protégées.
- Une branche par sujet : `feature-…`, `fix-…` ou `docs-…`.
- Messages de commit préfixés : `feat:`, `fix:`, `docs:`, `chore:`,
  `refactor:` ou `test:`.
- La CI (lint, tests, types, audit et couverture, compilation, bout en bout)
  doit passer avant fusion. Si une branche ne modifie que de la documentation
  (fichiers Markdown, licence), ses étapes sont ignorées
  (`scripts/ci-changes.sh`).

## Licence

Le code de Polymorphe est distribué sous licence
[GNU Affero General Public License v3.0](LICENSE) ou toute version ultérieure
(`AGPL-3.0-or-later`). Copyright (c) 2026 fremond.

Concrètement, vous pouvez utiliser, modifier et redistribuer le code, à
condition de :

- conserver la mention de copyright et citer le projet d'origine ;
- distribuer vos modifications sous la même licence ;
- fournir le code source modifié aux utilisateurs, y compris lorsque
  l'application est seulement hébergée et utilisée en ligne.

### Licence du contenu

La licence AGPL ne couvre que le code. Le contenu D&D 5e livré vient du SRD 5.1
de Wizards of the Coast, dans sa version anglaise et dans sa version française
officielle (DRS 5.1), toutes deux sous licence Creative Commons Attribution
4.0 : quiconque reprend ce contenu doit conserver cette attribution. Le détail
est dans [packages/content/NOTICE.md](packages/content/NOTICE.md).
