import { defineConfig } from "drizzle-kit";

/**
 * Configuration de drizzle-kit, qui génère les migrations SQL à partir du
 * schéma. Après une modification de `src/db/schema.ts` :
 *   pnpm --filter @polymorphe/api db:generate
 * Les migrations sont appliquées au démarrage de l'API.
 */
export default defineConfig({
  dialect: "postgresql",
  schema: "./src/db/schema.ts",
  out: "./drizzle",
});
