/**
 * Administration des comptes : l'admin crée un lien de réinitialisation que le
 * joueur utilise pour choisir un nouveau mot de passe, puis désactive le
 * compte, qui ne peut plus se connecter.
 */
import { expect, test } from "@playwright/test";

test("réinitialise le mot de passe d'un joueur, puis désactive son compte", async ({
  page,
  browser,
}) => {
  // Un joueur, invité par l'admin (la page porte la session de l'admin).
  const email = `joueur-${Date.now()}@example.test`;
  const invite = await page.request.post("/api/admin/invites", { data: { note: "e2e" } });
  const { token } = (await invite.json()) as { token: string };
  const player = await browser.newContext({ storageState: { cookies: [], origins: [] } });
  const registered = await player.request.post("/api/auth/register", {
    data: { token, name: "Joueur e2e", email, password: "ancien-secret-42" },
  });
  expect(registered.status()).toBe(201);

  // L'admin crée le lien depuis la ligne du compte.
  await page.goto("/admin");
  const row = page.getByRole("listitem").filter({ hasText: email });
  await row.getByRole("button", { name: "Réinitialiser le mot de passe" }).click();
  const link = await row.locator("code").innerText();
  expect(link).toMatch(/\/reset\/.+/);
  await expect(row.getByText(/Lien de réinitialisation valable jusqu'au/)).toBeVisible();

  // Le joueur choisit un nouveau mot de passe et arrive sur ses personnages.
  const playerPage = await player.newPage();
  await playerPage.goto(link);
  await expect(playerPage.getByText(/pour le compte de Joueur e2e/)).toBeVisible();
  await playerPage.getByLabel("Nouveau mot de passe").fill("nouveau-secret-42");
  await playerPage.getByRole("button", { name: "Changer le mot de passe" }).click();
  await expect(playerPage.getByText("Vos personnages")).toBeVisible();
  // Le lien a servi : il ne fonctionne plus.
  await playerPage.goto(link);
  await expect(playerPage.getByRole("heading", { name: "Lien expiré" })).toBeVisible();

  // L'admin désactive le compte (après confirmation) : le joueur est déconnecté.
  await page.reload();
  page.once("dialog", (dialog) => void dialog.accept());
  await row.getByRole("button", { name: "Désactiver" }).click();
  await expect(row.getByText("Désactivé", { exact: true })).toBeVisible();

  await playerPage.goto("/");
  await expect(playerPage).toHaveURL(/\/login/);
  await playerPage.getByLabel("E-mail").fill(email);
  await playerPage.getByLabel("Mot de passe").fill("nouveau-secret-42");
  await playerPage.getByRole("button", { name: "Se connecter" }).click();
  await expect(playerPage.getByText("Ce compte est désactivé.", { exact: false })).toBeVisible();

  await player.close();
});
