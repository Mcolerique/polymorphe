/**
 * Campagnes : la MJ (l'admin des tests) crée une table et en copie le lien ;
 * un joueur l'ouvre, y inscrit son personnage ; la MJ lit sa fiche en lecture
 * seule ; le joueur retire son personnage et quitte la table.
 */
import { expect, test } from "@playwright/test";

test("une MJ invite un joueur à sa table et lit sa fiche", async ({ page, browser }) => {
  // La MJ crée la campagne depuis la liste.
  const campaign = `Table ${Date.now()}`;
  await page.goto("/");
  await page.getByRole("link", { name: "Campagnes" }).click();
  await page.getByLabel("Nom de la campagne").fill(campaign);
  await page.getByLabel("Jeu").selectOption("dnd5e");
  await page.getByRole("button", { name: "Créer la campagne" }).click();
  await expect(page.getByRole("heading", { name: campaign })).toBeVisible();
  const link = await page.locator("code").innerText();
  expect(link).toMatch(/\/join\/[\w-]{12}$/);

  // Un joueur inscrit, avec un personnage nommé (créés par l'API).
  const player = await browser.newContext({ storageState: { cookies: [], origins: [] } });
  const username = `table-${Date.now()}`;
  const registered = await player.request.post("/api/auth/register", {
    data: { username, password: "un-secret-de-table" },
  });
  expect(registered.status()).toBe(201);
  const name = `Héroïne ${Date.now()}`;
  const blank = await (
    await player.request.post("/api/characters", { data: { systemId: "dnd5e" } })
  ).json();
  const data = { ...blank.character.data, identity: { ...blank.character.data.identity, name } };
  await player.request.post("/api/characters", { data: { systemId: "dnd5e", data } });

  // Il ouvre le lien et choisit son personnage.
  const playerPage = await player.newPage();
  await playerPage.goto(link);
  await expect(playerPage.getByRole("heading", { name: campaign })).toBeVisible();
  await playerPage.getByLabel(name).check();
  await playerPage.getByRole("button", { name: "Rejoindre la table" }).click();
  await expect(playerPage.getByRole("heading", { name: campaign })).toBeVisible();
  await expect(playerPage.getByRole("link", { name })).toBeVisible();
  // Le joueur ne voit pas le lien de la table : seule la MJ invite.
  await expect(playerPage.locator("code")).toHaveCount(0);

  // La MJ voit le personnage et ouvre sa fiche, en lecture seule.
  await page.reload();
  await page.getByRole("link", { name }).click();
  await expect(page.getByText(/Lecture seule/)).toBeVisible();
  await expect(page.getByRole("heading", { name })).toBeVisible();
  await expect(page.getByRole("textbox")).toHaveCount(0);
  await page.getByRole("link", { name: "← Retour à la campagne" }).click();

  // Le joueur retire son personnage : il quitte la table, qui se vide.
  playerPage.once("dialog", (dialog) => void dialog.accept());
  await playerPage.getByRole("button", { name: "Retirer de la table" }).click();
  await expect(playerPage).toHaveURL(/\/campaigns$/);
  await page.reload();
  await expect(page.getByText(/Aucun personnage pour l'instant/)).toBeVisible();

  await player.close();
});

test("un personnage créé depuis le lien rejoint la table directement", async ({
  page,
  browser,
}) => {
  // Une table Cyberpunk RED, créée par l'API pour la MJ.
  const campaign = `Night City ${Date.now()}`;
  const created = await (
    await page.request.post("/api/campaigns", { data: { name: campaign, systemId: "cpr" } })
  ).json();
  const { campaign: details } = await (
    await page.request.get(`/api/campaigns/${created.campaign.id}`)
  ).json();

  // Un joueur sans personnage ouvre le lien et passe par l'assistant.
  const player = await browser.newContext({ storageState: { cookies: [], origins: [] } });
  await player.request.post("/api/auth/register", {
    data: { username: `nouveau-${Date.now()}`, password: "un-secret-de-table" },
  });
  const playerPage = await player.newPage();
  await playerPage.goto(`/join/${details.joinCode}`);
  await playerPage.getByRole("link", { name: "Créer un personnage" }).click();
  await expect(playerPage.getByText(`rejoindra la table ${campaign}`)).toBeVisible();
  await playerPage.getByRole("button", { name: /^Solo/ }).click();
  await playerPage
    .getByRole("navigation", { name: "Étapes de la création" })
    .getByRole("button", { name: "Personnage" })
    .click();
  const handle = playerPage.getByLabel("Pseudo");
  await handle.fill("Razor");
  await handle.press("Enter");
  await playerPage.getByRole("button", { name: "Créer le personnage" }).click();

  // La création mène à la campagne, où le personnage est déjà inscrit.
  await expect(playerPage.getByRole("heading", { name: campaign })).toBeVisible();
  await expect(playerPage.getByRole("link", { name: "Razor" })).toBeVisible();

  await player.close();
});
