# Polymorphe — conventions de travail

L'architecture et les décisions de conception sont dans
[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Branches

- `main` : branche d'intégration. On n'y pousse jamais directement : tout passe
  par une merge request.
- `prod` : version stable. On y arrive uniquement par merge request depuis
  `main`, et chaque passage en `prod` reçoit un tag de version (`v0.1.0`).
- `main` et `prod` sont protégées sur la forge : pas de push direct, pipeline
  verte exigée avant fusion.
- Une branche par sujet, nommée `feature-{nom}`, `fix-{nom}` ou `docs-{nom}`.

## Commits

- Le message commence par `feat:`, `fix:`, `docs:`, `chore:`, `refactor:` ou
  `test:`.
- Aucune mention de Claude dans un commit : pas de ligne `Co-Authored-By`, pas
  de signature.

## Code

- Le code est commenté.
- Tout texte affiché passe par `t("…")` (français dans le code, traduction
  anglaise dans `apps/web/src/locales/en.ts`) : le test `translate.test.ts`
  échoue tant qu'une traduction manque. Une phrase reste entière dans un seul
  `t()`, avec ses valeurs en repères (`t("Niveau {0}", [level])`), jamais
  découpée en morceaux.

## Pipeline

Forgejo Actions, dans `.forgejo/workflows/ci.yml`. Étapes, chacune dépendant
de la précédente :

- `lint` : ESLint et formatage Prettier.
- `test` : Vitest.
- `quality` : vérification des types et audit des dépendances (échec à partir
  d'une faille « high »).
- `build` : compilation de l'API et du front.

Le déploiement automatique n'est pas encore en place.

## Commandes

Node est installé via fnm et n'est disponible que dans fish : lancer les
commandes avec `fish -lc '…'`. À la racine : `pnpm lint`, `pnpm typecheck`,
`pnpm test`, `pnpm build`, `pnpm dev`. Pour régénérer le contenu du SRD :
`pnpm --filter @polymorphe/content srd:fetch` puis `srd:convert`. Les textes
français des monstres et objets magiques (`packages/content/sources/`) se
régénèrent depuis les PDF officiels du SRD 5.1 (anglais puis français) avec
`pnpm --filter @polymorphe/content srd:extract-fr <srd-en.pdf> <srd-fr.pdf>`
(demande `pdftotext`). Après une
modification du schéma de base (`apps/api/src/db/schema.ts`) :
`pnpm --filter @polymorphe/api db:generate`. En développement, la base est un
PGlite dans `apps/api/.data/` (non versionné) ; une seule instance de l'API
peut l'ouvrir à la fois. Au premier lancement de l'application, il faut
créer le compte admin (page `/setup`). Si le front affiche une page blanche
avec « does not provide an export named » après une modification d'un paquet
partagé, redémarrer le serveur Vite : son cache garde l'ancienne version. TypeScript reste en 6.x tant que
typescript-eslint ne prend pas en charge la 7.
