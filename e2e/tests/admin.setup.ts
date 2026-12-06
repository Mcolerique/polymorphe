/**
 * Premier lancement : la base est vide, l'application demande de créer le
 * compte administrateur. Sa session sert ensuite à tous les tests.
 */
import { expect, test as setup } from "@playwright/test";
import { ADMIN_STATE } from "../playwright.config.ts";
import { ADMIN } from "./fixtures.ts";

setup("crée le compte administrateur", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveURL(/\/setup$/);
  await page.getByLabel("Identifiant", { exact: true }).fill(ADMIN.username);
  await page.getByLabel("E-mail (facultatif)").fill(ADMIN.email);
  await page.getByLabel("Mot de passe").fill(ADMIN.password);
  await page.getByRole("button", { name: "Créer le compte" }).click();
  await expect(page.getByText("Vos personnages")).toBeVisible();
  await page.context().storageState({ path: ADMIN_STATE });
});
