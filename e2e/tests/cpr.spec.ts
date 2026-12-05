/** Cyberpunk RED : création d'un personnage avec l'assistant. */
import { expect, test } from "@playwright/test";

test("crée un edgerunner avec un rôle et un pseudo", async ({ page }) => {
  await page.goto("/characters/new/cpr");
  await page.getByRole("button", { name: /^Solo/ }).click();

  // Les points à répartir se règlent, et le compteur les suit.
  await page
    .getByRole("navigation", { name: "Étapes de la création" })
    .getByRole("button", { name: "CARAC et compétences" })
    .click();
  const budget = page.getByLabel("Points de CARAC à répartir");
  await budget.fill("70");
  await budget.press("Tab");
  await expect(page.getByText("60 / 70 points")).toBeVisible();

  await page
    .getByRole("navigation", { name: "Étapes de la création" })
    .getByRole("button", { name: "Personnage" })
    .click();
  const handle = page.getByLabel("Pseudo");
  await handle.fill("Razor");
  await handle.press("Enter");
  await page.getByRole("button", { name: "Créer le personnage" }).click();

  await expect(page).toHaveURL(/\/characters\/[0-9a-f-]{36}$/);
  await expect(page.getByLabel("Pseudo")).toHaveValue("Razor");
  await expect(page.getByText("Solo 4")).toBeVisible();
});
