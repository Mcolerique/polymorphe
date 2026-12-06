/**
 * Fiche à imprimer : depuis la fiche, « Imprimer » ouvre la version papier du
 * personnage ; à l'impression, seule la feuille reste, et le PDF se crée.
 */
import { expect, test } from "@playwright/test";

test("ouvre la fiche à imprimer et l'enregistre en PDF", async ({ page }) => {
  // Un personnage nommé, créé directement par l'API.
  const name = `Imprimé ${Date.now()}`;
  const blank = await (
    await page.request.post("/api/characters", { data: { systemId: "dnd5e" } })
  ).json();
  const data = { ...blank.character.data, identity: { ...blank.character.data.identity, name } };
  const created = await (
    await page.request.post("/api/characters", { data: { systemId: "dnd5e", data } })
  ).json();

  await page.goto(`/characters/${created.character.id}`);
  await page.getByRole("link", { name: "Imprimer" }).click();
  await expect(page).toHaveURL(new RegExp(`/characters/${created.character.id}/print$`));
  await expect(page.getByRole("heading", { name })).toBeVisible();
  // Le titre de la page devient le nom proposé pour le PDF.
  await expect(page).toHaveTitle(name);
  const print = page.getByRole("button", { name: "Imprimer ou enregistrer en PDF" });
  await expect(print).toBeVisible();

  // À l'impression, les barres de l'application disparaissent, la fiche reste.
  await page.emulateMedia({ media: "print" });
  await expect(print).toBeHidden();
  await expect(page.getByRole("link", { name: "Mon compte" })).toBeHidden();
  await expect(page.getByRole("heading", { name })).toBeVisible();
  const pdf = await page.pdf({ preferCSSPageSize: true });
  expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");

  // Retour à la fiche : son titre d'origine revient.
  await page.emulateMedia({ media: "screen" });
  await page.getByRole("link", { name: "← Retour à la fiche" }).click();
  await expect(page).toHaveURL(new RegExp(`/characters/${created.character.id}$`));
  await expect(page).toHaveTitle("Polymorphe");
});
