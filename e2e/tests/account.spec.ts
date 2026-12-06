/**
 * Connexion et déconnexion. Le test part sans session : se déconnecter ne doit
 * pas fermer la session partagée par les autres tests.
 */
import { expect, test } from "@playwright/test";
import { ADMIN } from "./fixtures.ts";

test.use({ storageState: { cookies: [], origins: [] } });

test("se connecte, refuse un mauvais mot de passe, puis se déconnecte", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveURL(/\/login/);

  // Un mauvais mot de passe est refusé avec un message.
  await page.getByLabel("Identifiant ou e-mail").fill(ADMIN.username);
  await page.getByLabel("Mot de passe").fill("mauvais mot de passe");
  await page.getByRole("button", { name: "Se connecter" }).click();
  await expect(page.getByText("Identifiant ou mot de passe incorrect.")).toBeVisible();

  // L'e-mail du compte sert aussi d'identifiant.
  await page.getByLabel("Identifiant ou e-mail").fill(ADMIN.email);
  await page.getByLabel("Mot de passe").fill(ADMIN.password);
  await page.getByRole("button", { name: "Se connecter" }).click();
  await expect(page.getByText("Vos personnages")).toBeVisible();

  await page.getByRole("button", { name: "Se déconnecter" }).click();
  await expect(page).toHaveURL(/\/login/);
});
