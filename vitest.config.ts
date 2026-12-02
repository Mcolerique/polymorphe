// Configuration Vitest de la racine : sert uniquement à mesurer la couverture
// de code de tout le monorepo en un seul rapport (`pnpm coverage`).
// Les tests de chaque paquet restent lancés par `pnpm test`, paquet par paquet.
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // Chaque paquet testé est un projet Vitest : il garde sa propre
    // configuration (celle de Vite pour le front) et ses propres tests.
    // Les systèmes de jeu sont listés un par un via leur dossier parent,
    // pour ne pas prendre `packages/systems` lui-même pour un projet.
    projects: ["apps/*", "packages/core", "packages/content", "packages/systems/*"],
    coverage: {
      // Mesure native de Node (V8) : aucune instrumentation du code.
      provider: "v8",
      // Tout le code source compte, même un fichier qu'aucun test n'importe :
      // il apparaît alors à 0 % au lieu d'être ignoré.
      include: ["apps/*/src/**/*.{ts,tsx}", "packages/**/src/**/*.{ts,tsx}"],
      exclude: ["**/*.test.{ts,tsx}", "**/*.d.ts"],
      // Résumé lisible dans les logs, rapport HTML à télécharger depuis la
      // pipeline, et résumé JSON pour d'éventuels outils.
      reporter: ["text-summary", "html", "json-summary"],
      reportsDirectory: "coverage",
      // Seuils minimaux, fixés juste sous la couverture mesurée au moment de
      // leur mise en place : la pipeline échoue si la couverture baisse.
      // À relever au fil des nouveaux tests.
      thresholds: {
        lines: 35,
        functions: 18,
        branches: 24,
        statements: 34,
      },
    },
  },
});
