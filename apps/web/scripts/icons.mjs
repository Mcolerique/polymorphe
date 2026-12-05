/**
 * Régénère les icônes PNG de l'application installable à partir des SVG de
 * `public/icons/` : `pnpm --filter @polymorphe/web icons`.
 *
 * Les SVG sont la source ; un designer qui change l'icône modifie les SVG puis
 * relance ce script. Le rendu passe par le Chromium de Playwright, déjà
 * installé pour les tests de bout en bout (paquet `e2e`) : pas de dépendance
 * de plus pour le front.
 */
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const icons = path.join(here, "..", "public", "icons");
// Playwright est une dépendance du paquet e2e : on le charge depuis là.
const require = createRequire(path.join(here, "..", "..", "..", "e2e", "package.json"));
const { chromium } = require("@playwright/test");

/** Chaque PNG : sa source, sa taille en pixels. */
const OUTPUTS = [
  // Icônes ordinaires (bureau, liste des applications).
  { source: "icon.svg", file: "icon-192.png", size: 192 },
  { source: "icon.svg", file: "icon-512.png", size: 512 },
  // Icône « maskable » : Android la découpe à la forme du lanceur.
  { source: "icon-maskable.svg", file: "icon-maskable-512.png", size: 512 },
  // iOS arrondit lui-même les coins : on part de l'icône pleine.
  { source: "icon-maskable.svg", file: "apple-touch-icon.png", size: 180 },
];

const browser = await chromium.launch();
try {
  for (const { source, file, size } of OUTPUTS) {
    const svg = await readFile(path.join(icons, source), "utf8");
    const page = await browser.newPage({ viewport: { width: size, height: size } });
    await page.setContent(
      `<style>html,body{margin:0;background:transparent}svg{display:block;width:${size}px;height:${size}px}</style>${svg}`,
    );
    await page.screenshot({ path: path.join(icons, file), omitBackground: true });
    await page.close();
    console.log(`${file} (${size} px)`);
  }
} finally {
  await browser.close();
}
