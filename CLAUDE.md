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

## Pipeline

Étapes prévues : lint, test, quality, build, puis deploy si l'automatisation
est possible.

## Commandes

Node est installé via fnm et n'est disponible que dans fish : lancer les
commandes avec `fish -lc '…'`. À la racine : `pnpm lint`, `pnpm typecheck`,
`pnpm test`, `pnpm build`, `pnpm dev`. TypeScript reste en 6.x tant que
typescript-eslint ne prend pas en charge la 7.
