/**
 * Modèles de PNJ : la MJ (l'admin des tests) crée des PNJ dans le workshop,
 * avec ce qu'elle saisit pour eux et ce qu'elle reprend du workshop.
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
