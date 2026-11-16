# Polymorphe — conventions de travail

L'architecture et les décisions de conception sont dans
[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Branches

- `main` : branche d'intégration. On n'y pousse jamais directement : tout passe
  par une merge request.
- `prod` : version stable.
- Une branche par fonctionnalité, nommée `feature-{nom}`.

## Commits

- Le message commence par `feat:`, `fix:` ou `docs:`.
- Aucune mention de Claude dans un commit : pas de ligne `Co-Authored-By`, pas
  de signature.

## Code

- Le code est commenté.

## Pipeline

Étapes prévues : lint, test, quality, build, puis deploy si l'automatisation
est possible.
