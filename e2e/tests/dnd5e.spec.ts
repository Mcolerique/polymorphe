/**
 * D&D 5e : création d'un personnage avec l'assistant, montée de niveau, puis
 * sauvegarde automatique vérifiée en rechargeant la fiche.
 */
import { expect, test, type Page } from "@playwright/test";
import { waitForSave } from "./fixtures.ts";

/** Ouvre une étape de l'assistant par la liste des étapes (« 2. Classe »). */
async function step(page: Page, title: string) {
  const escaped = title.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  await page
    .getByRole("navigation", { name: "Étapes de la création" })
    // Le nom peut être suivi de l'infobulle « Des éléments restent à compléter ».
    .getByRole("button", { name: new RegExp(`^\\d+\\.\\s*${escaped}(?: |$)`) })
    .click();
  await expect(page.getByRole("heading", { level: 2, name: title })).toBeVisible();
}

test("crée un personnage, le fait monter de niveau et retrouve tout après rechargement", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Créer un personnage" }).click();
  await page.getByRole("button", { name: "D&D 5e" }).click();
  await expect(page).toHaveURL(/\/characters\/new\/dnd5e$/);

  // Race, classe, historique : des cartes à sélectionner.
  await page.getByRole("button", { name: /^Humain/ }).click();
  await step(page, "Classe");
  await page.getByRole("button", { name: /^Guerrier/ }).click();
  await step(page, "Historique");
  await page.getByRole("button", { name: /^Acolyte/ }).click();

  // Caractéristiques : répartition standard, la Force reçoit 15.
  await step(page, "Niveau et caractéristiques");
  await page.getByRole("radio", { name: "Répartition standard" }).check();
  await expect(page.getByLabel("Valeur de Force")).toHaveValue("15");

  await step(page, "Personnage");
  const name = page.getByLabel("Nom du personnage");
  await name.fill("Brunhilde");
  await name.press("Enter");
  await page.getByRole("button", { name: "Créer le personnage" }).click();

  // La fiche s'ouvre sur le personnage créé.
  await expect(page).toHaveURL(/\/characters\/[0-9a-f-]{36}$/);
  await expect(page.getByLabel("Nom du personnage")).toHaveValue("Brunhilde");
  await expect(page.getByText("Guerrier 1 · Humain · Acolyte")).toBeVisible();

  // Montée au niveau 2 : la classe est déjà choisie, on suit les étapes.
  await page.getByRole("button", { name: "Monter de niveau" }).click();
  for (let next = page.getByRole("button", { name: "Suivant" }); await next.isVisible();) {
    await next.click();
  }
  await page.getByRole("button", { name: /^Valider le niveau 2/ }).click();
  await expect(page.getByText("Guerrier 2 · Humain · Acolyte")).toBeVisible();

  // Les PV se modifient directement ; tout est enregistré sans action.
  const hp = page.getByLabel("Points de vie actuels");
  await hp.fill("7");
  await hp.press("Enter");
  await waitForSave(page);
  await page.reload();
  await expect(page.getByText("Guerrier 2 · Humain · Acolyte")).toBeVisible();
  await expect(page.getByLabel("Points de vie actuels")).toHaveValue("7");
});
