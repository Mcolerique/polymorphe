/**
 * Tests de bout en bout : l'application complète (API et front) dans un
 * vrai navigateur, sur une base vide recréée à chaque lancement.
 *
 * L'instance de test a ses propres ports (API 3200, front 5200) : elle tourne
 * à côté d'un `pnpm dev` sans le gêner. Le projet « setup » crée le compte
 * administrateur ; les autres tests réutilisent sa session.
 */
import { fileURLToPath } from "node:url";
import { defineConfig, devices } from "@playwright/test";

const API_PORT = 3200;
const WEB_PORT = 5200;
/** Base PGlite des tests, effacée au démarrage de l'API. */
const DATA_DIR = fileURLToPath(new URL("./.data", import.meta.url));
/** Session de l'administrateur, enregistrée par le projet « setup ». */
export const ADMIN_STATE = fileURLToPath(new URL("./.auth/admin.json", import.meta.url));

export default defineConfig({
  testDir: "./tests",
  // Une seule base partagée : les tests s'enchaînent sans parallélisme.
  workers: 1,
  fullyParallel: false,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? "list" : [["list"], ["html", { open: "never" }]],
  timeout: 60_000,
  use: {
    baseURL: `http://localhost:${WEB_PORT}`,
    // L'interface suit la langue du navigateur : on la fixe en français.
    locale: "fr-FR",
    trace: "retain-on-failure",
  },
  projects: [
    { name: "setup", testMatch: /setup\.ts/ },
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"], locale: "fr-FR", storageState: ADMIN_STATE },
      dependencies: ["setup"],
    },
  ],
  webServer: [
    {
      command: `rm -rf "${DATA_DIR}" && node src/index.ts`,
      cwd: "../apps/api",
      env: { PORT: String(API_PORT), PGLITE_DIR: DATA_DIR },
      url: `http://localhost:${API_PORT}/health`,
      reuseExistingServer: false,
      timeout: 120_000,
    },
    {
      command: "pnpm exec vite",
      cwd: "../apps/web",
      env: { WEB_PORT: String(WEB_PORT), API_URL: `http://localhost:${API_PORT}` },
      url: `http://localhost:${WEB_PORT}`,
      reuseExistingServer: false,
      timeout: 120_000,
    },
  ],
});
