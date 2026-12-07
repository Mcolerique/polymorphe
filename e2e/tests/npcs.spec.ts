/**
 * PNJ : la MJ (l'admin des tests) crée des modèles dans le workshop, avec ce
 * qu'elle saisit pour eux et ce qu'elle reprend du workshop ; puis elle fait
 * entrer des PNJ dans ses campagnes et suit leur état en partie.
 */
import { expect, test } from "@playwright/test";

/** Une image PNG d'un pixel, pour l'image du PNJ. */
const PIXEL = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64",
);

test("une MJ crée un modèle de PNJ Cyberpunk RED avec son image", async ({ page }) => {
  const name = `Boosterganger ${Date.now()}`;
  // Une arme du workshop, que le PNJ reprendra.
  const pistol = `Pistolet lourd ${Date.now()}`;
  await page.request.post("/api/workshop/cpr/entries", {
    data: {
      type: "weapon",
      name: { en: pistol, fr: pistol },
      tags: [],
      data: { skill: "handgun", damage: "3d6", rof: 2, magazine: 8, traits: ["fiable"] },
    },
  });
  await page.goto("/workshop/cpr/new/npc");
  await expect(page.getByRole("heading", { name: "Nouveau PNJ" })).toBeVisible();
  await page.getByLabel("Nom", { exact: true }).fill(name);

  // L'image se choisit comme un portrait.
  await page.locator('input[type="file"]').setInputFiles({
    name: "pnj.png",
    mimeType: "image/png",
    buffer: PIXEL,
  });
  await expect(page.getByRole("button", { name: "Changer le portrait" })).toBeVisible();

  await page.getByLabel("Rôle", { exact: true }).fill("Boosterganger");
  await page.getByLabel("Points de santé").fill("30");
  await page.getByLabel("PA du corps").fill("7");
  await page.getByLabel("Ajouter une compétence", { exact: true }).selectOption("brawling");
  await page.getByLabel("Base de Bagarre").fill("12");
  // Une arme saisie pour le PNJ, une autre reprise du workshop.
  await page.getByRole("button", { name: "Créer une arme pour ce PNJ" }).click();
  await page.getByLabel("Nom de l'arme 1").fill("Couteau");
  await page.getByLabel("Dégâts de l'arme 1").fill("1d6");
  await page.getByLabel("Chercher une arme du workshop").fill(pistol);
  await page.getByRole("button", { name: "Reprendre" }).click();
  await expect(page.getByLabel("Nom de l'arme 2")).toHaveValue(pistol);
  await page.getByRole("button", { name: "Enregistrer", exact: true }).click();

  // La page du modèle montre l'image et le bloc de statistiques.
  await expect(page.getByRole("heading", { name })).toBeVisible();
  await expect(page.getByRole("img", { name: `Image de ${name}` })).toBeVisible();
  await expect(page.getByText(/PS 30 · grièvement blessé à 15 · PA tête 0, corps 7/)).toBeVisible();
  await expect(page.getByText("Bagarre 12")).toBeVisible();
  await expect(page.getByText("Couteau")).toBeVisible();
  await expect(page.getByText(`${pistol} 3d6 · CdT 2 · fiable`)).toBeVisible();
});

test("une MJ crée un PNJ Avatar avec un état inventé et une technique du workshop", async ({
  page,
}) => {
  const name = `Capitaine ${Date.now()}`;
  const technique = `Mur de lances ${Date.now()}`;
  await page.request.post("/api/workshop/avatar/entries", {
    data: {
      type: "technique",
      name: { en: technique, fr: technique },
      tags: [],
      data: {
        approach: "defend_maneuver",
        training: "weapons",
        description: { en: "Repousse un ennemi." },
      },
    },
  });
  await page.goto("/workshop/avatar/new/npc");
  await page.getByLabel("Nom", { exact: true }).fill(name);
  await page.getByLabel("Rang").selectOption("major");
  await expect(page.getByLabel("Cases de fatigue")).toHaveValue("5");
  await page.getByLabel("En colère").check();
  await page.getByLabel("États propres au PNJ", { exact: true }).fill("Humilié");
  await page.getByLabel("Chercher une technique du workshop").fill(technique);
  await page.getByRole("button", { name: "Reprendre" }).click();
  await page.getByRole("button", { name: "Enregistrer", exact: true }).click();

  await expect(page.getByRole("heading", { name })).toBeVisible();
  await expect(page.getByText("États : En colère, Humilié")).toBeVisible();
  await expect(page.getByText(technique)).toBeVisible();
  await expect(page.getByText("Repousse un ennemi.")).toBeVisible();
});

test("une MJ fait entrer deux gobelins dans sa campagne et suit leur état", async ({ page }) => {
  const campaign = `Donjon ${Date.now()}`;
  const { campaign: created } = await (
    await page.request.post("/api/campaigns", { data: { name: campaign, systemId: "dnd5e" } })
  ).json();
  await page.goto(`/campaigns/${created.id}`);

  // Sans focus dans la recherche, aucune suggestion.
  await expect(page.getByText("Cherchez un modèle par son nom")).toBeHidden();

  // Deux exemplaires du gobelin du SRD, numérotés.
  await page.getByLabel("Exemplaires").fill("2");
  await page.getByLabel("Chercher un modèle du workshop").fill("gobelin");
  await page.getByRole("button", { name: "Ajouter Gobelin", exact: true }).click();
  await expect(page.getByText("Ajouté : Gobelin 1, Gobelin 2")).toBeVisible();
  // Les suggestions flottent sous la recherche tant qu'elle a le focus ; Échap les ferme.
  await page.getByLabel("Chercher un modèle du workshop").press("Escape");
  await expect(page.getByRole("button", { name: "Ajouter Gobelin", exact: true })).toBeHidden();

  // Le premier prend des dégâts et un état.
  await page.getByRole("button", { name: /^Gobelin 1/ }).click();
  await expect(page.getByText("Bloc de statistiques")).toBeVisible();
  await page.getByLabel("Montant des dégâts ou des soins").fill("3");
  await page.getByRole("button", { name: "Dégâts" }).click();
  await page.getByRole("button", { name: "empoisonné" }).click();
  await expect(page.getByText("PV 4/7 · empoisonné")).toBeVisible();
  await page.getByLabel("Notes sur Gobelin 1").fill("Garde la porte nord.");
  await page.getByLabel("Notes sur Gobelin 1").blur();

  // Le second est vaincu.
  await page.getByRole("button", { name: /^Gobelin 1/ }).click();
  await page.getByRole("button", { name: /^Gobelin 2/ }).click();
  await page.getByRole("button", { name: "Marquer vaincu" }).click();
  await expect(page.getByRole("button", { name: /^Gobelin 2 \(vaincu\)/ })).toBeVisible();

  // Tout est enregistré.
  await page.reload();
  await expect(page.getByText("PV 4/7 · empoisonné")).toBeVisible();
  await expect(page.getByRole("button", { name: /^Gobelin 2 \(vaincu\)/ })).toBeVisible();
  await page.getByRole("button", { name: /^Gobelin 1/ }).click();
  await expect(page.getByLabel("Notes sur Gobelin 1")).toHaveValue("Garde la porte nord.");
});

test("une MJ crée un PNJ Cyberpunk RED pour sa campagne, sans modèle", async ({ page }) => {
  const { campaign } = await (
    await page.request.post("/api/campaigns", {
      data: { name: `Night City ${Date.now()}`, systemId: "cpr" },
    })
  ).json();
  await page.goto(`/campaigns/${campaign.id}`);
  await page.getByRole("link", { name: "Créer un PNJ pour cette campagne" }).click();
  await expect(page.getByRole("heading", { name: "Nouveau PNJ de campagne" })).toBeVisible();
  await page.getByLabel("Nom", { exact: true }).fill("Garde d'Arasaka");
  await page.getByLabel("PA du corps").fill("11");
  await page.getByRole("button", { name: "Enregistrer", exact: true }).click();

  // De retour sur la campagne : ses PS et son armure, que les tirs usent.
  await expect(page.getByText("PS 35/35 · PA 0/11")).toBeVisible();
  await page.getByRole("button", { name: /^Garde d'Arasaka/ }).click();
  await page.getByRole("button", { name: "Usure −1" }).nth(1).click();
  await page.getByLabel("Montant des dégâts ou des soins").fill("20");
  await page.getByRole("button", { name: "Dégâts" }).click();
  await expect(page.getByText("PS 15/35 · PA 0/10 · Grièvement blessé")).toBeVisible();
});
