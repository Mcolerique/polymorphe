/**
 * Comptes : un joueur crée son compte lui-même depuis la page de connexion ;
 * l'admin crée un lien de réinitialisation que le joueur utilise pour choisir
 * un nouveau mot de passe, puis bannit le compte, qui ne peut plus se connecter.
 */
import { expect, test } from "@playwright/test";

test("un joueur s'inscrit ; l'admin réinitialise son mot de passe puis le bannit", async ({
  page,
  browser,
}) => {
  // Le joueur s'inscrit sans e-mail, depuis la page de connexion.
  const username = `Joueur-${Date.now()}`;
  const player = await browser.newContext({ storageState: { cookies: [], origins: [] } });
  const playerPage = await player.newPage();
  await playerPage.goto("/");
  await expect(playerPage).toHaveURL(/\/login/);
  await playerPage.getByRole("link", { name: "Créer un compte" }).click();
  await expect(playerPage.getByRole("heading", { name: "Créer un compte" })).toBeVisible();
  await playerPage.getByLabel("Identifiant", { exact: true }).fill(username);
  await playerPage.getByLabel("Mot de passe").fill("ancien-secret-42");
  await playerPage.getByRole("button", { name: "Créer mon compte" }).click();
  // Texte exact : l'introduction de l'inscription parle aussi de « vos personnages ».
  await expect(playerPage.getByText("Vos personnages", { exact: true })).toBeVisible();

  // L'admin crée le lien depuis la ligne du compte (la page porte sa session).
  await page.goto("/admin");
  const row = page.getByRole("listitem").filter({ hasText: username });
  await row.getByRole("button", { name: "Réinitialiser le mot de passe" }).click();
  const link = await row.locator("code").innerText();
  expect(link).toMatch(/\/reset\/.+/);
  await expect(row.getByText(/Lien de réinitialisation valable jusqu'au/)).toBeVisible();

  // Le joueur choisit un nouveau mot de passe et arrive sur ses personnages.
  await playerPage.goto(link);
  await expect(playerPage.getByText(`pour le compte de ${username}`)).toBeVisible();
  await playerPage.getByLabel("Nouveau mot de passe").fill("nouveau-secret-42");
  await playerPage.getByRole("button", { name: "Changer le mot de passe" }).click();
  await expect(playerPage.getByText("Vos personnages")).toBeVisible();
  // Le lien a servi : il ne fonctionne plus.
  await playerPage.goto(link);
  await expect(playerPage.getByRole("heading", { name: "Lien expiré" })).toBeVisible();

  // L'admin bannit le compte (après confirmation) : le joueur est déconnecté.
  await page.reload();
  page.once("dialog", (dialog) => void dialog.accept());
  await row.getByRole("button", { name: "Bannir" }).click();
  await expect(row.getByText("Banni", { exact: true })).toBeVisible();

  await playerPage.goto("/");
  await expect(playerPage).toHaveURL(/\/login/);
  // L'identifiant ne tient pas compte de la casse.
  await playerPage.getByLabel("Identifiant ou e-mail").fill(username.toLowerCase());
  await playerPage.getByLabel("Mot de passe").fill("nouveau-secret-42");
  await playerPage.getByRole("button", { name: "Se connecter" }).click();
  await expect(playerPage.getByText("Ce compte a été banni.", { exact: false })).toBeVisible();

  await player.close();
});
