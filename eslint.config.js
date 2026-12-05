// Configuration ESLint unique pour tout le monorepo.
import js from "@eslint/js";
import tseslint from "typescript-eslint";
import reactHooks from "eslint-plugin-react-hooks";
import prettier from "eslint-config-prettier";
import globals from "globals";

export default tseslint.config(
  // Dossiers générés : jamais analysés.
  { ignores: ["**/dist/**", "**/node_modules/**", "**/coverage/**"] },

  // Règles de base JavaScript et TypeScript.
  js.configs.recommended,
  ...tseslint.configs.recommended,

  // Code exécuté par Node : API et fichiers de configuration.
  {
    files: [
      "apps/api/**/*.ts",
      "packages/content/**/*.ts",
      "**/*.config.{js,ts}",
      "apps/web/scripts/**/*.mjs",
    ],
    languageOptions: { globals: globals.node },
  },

  // Code exécuté dans le navigateur : règles des hooks React.
  {
    files: ["apps/web/**/*.{ts,tsx}"],
    languageOptions: { globals: globals.browser },
    plugins: { "react-hooks": reactHooks },
    rules: reactHooks.configs.recommended.rules,
  },

  // Service worker de l'application installable : il tourne hors de la page.
  {
    files: ["apps/web/public/sw.js"],
    languageOptions: { globals: globals.serviceworker },
  },

  // En dernier : désactive les règles de style que Prettier gère déjà.
  prettier,
);
