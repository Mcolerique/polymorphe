# polymorphe

Gestionnaire de fiches de personnage de JDR multi-systèmes.

## Démarrer

Prérequis : Node.js 26 et pnpm.

```bash
pnpm install     # installe les dépendances de tout le monorepo
pnpm dev         # lance l'API (port 3000) et le front (port 5173)
```

Autres commandes, à la racine :

| Commande         | Rôle                                  |
| ---------------- | ------------------------------------- |
| `pnpm lint`      | ESLint et vérification du formatage   |
| `pnpm format`    | reformate le code avec Prettier       |
| `pnpm typecheck` | vérifie les types de tous les paquets |
| `pnpm test`      | lance les tests (Vitest)              |
| `pnpm build`     | compile l'API et le front             |

L'architecture est décrite dans [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).
