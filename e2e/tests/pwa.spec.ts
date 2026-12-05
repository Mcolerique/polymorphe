/**
 * Application installable : la page annonce son manifeste, et celui-ci donne
 * ce que les navigateurs demandent pour proposer l'installation. Le service
 * worker n'est enregistré qu'en production : il n'est pas testé ici, face au
 * serveur de développement.
 */
import { expect, test } from "@playwright/test";

test("annonce un manifeste installable", async ({ page }) => {
  await page.goto("/");
  const href = await page.locator('link[rel="manifest"]').getAttribute("href");
  expect(href).toBeTruthy();

  const response = await page.request.get(href!);
  expect(response.ok()).toBe(true);
  const manifest = (await response.json()) as {
    name: string;
    start_url: string;
    display: string;
    icons: { src: string; sizes: string; purpose?: string }[];
  };
  expect(manifest.name).toBe("Polymorphe");
  expect(manifest.start_url).toBe("/");
  expect(manifest.display).toBe("standalone");
  // Chrome demande des icônes de 192 et 512 pixels ; Android, une « maskable ».
  for (const size of ["192x192", "512x512"]) {
    expect(manifest.icons.some((icon) => icon.sizes === size)).toBe(true);
  }
  expect(manifest.icons.some((icon) => icon.purpose === "maskable")).toBe(true);
  // Chaque icône annoncée existe.
  for (const icon of manifest.icons) {
    expect((await page.request.get(icon.src)).ok()).toBe(true);
  }
});
