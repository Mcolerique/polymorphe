/**
 * Fichier de personnage : on exporte un personnage depuis l'accueil, puis on
 * réimporte le fichier téléchargé, qui crée une copie et ouvre sa fiche.
 */
import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";

test("exporte un personnage puis le réimporte", async ({ page }) => {
  // Un personnage nommé, créé directement par l'API.
  const name = `Exporté ${Date.now()}`;
  const blank = await (
    await page.request.post("/api/characters", { data: { systemId: "dnd5e" } })
  ).json();
  const data = { ...blank.character.data, identity: { ...blank.character.data.identity, name } };
  const created = await (
    await page.request.post("/api/characters", { data: { systemId: "dnd5e", data } })
  ).json();

  // Export depuis sa carte : un fichier JSON au nom du personnage.
  await page.goto("/");
  const card = page.getByRole("listitem").filter({ hasText: name });
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    card.getByRole("button", { name: "Exporter" }).click(),
  ]);
  expect(download.suggestedFilename()).toMatch(/^exporte-\d+\.dnd5e\.json$/);
  const file = await download.path();
  const content = JSON.parse(await readFile(file, "utf8"));
  expect(content).toMatchObject({ format: "polymorphe.character", systemId: "dnd5e" });

  // Import : une copie, dont la fiche s'ouvre.
  await page.getByLabel("Fichier de personnage à importer").setInputFiles(file);
  await expect(page).toHaveURL(/\/characters\/[0-9a-f-]{36}$/);
  expect(page.url()).not.toContain(created.character.id);
  await expect(page.getByRole("textbox", { name: "Nom du personnage" })).toHaveValue(name);

  // Un fichier qui n'en est pas un est refusé avec un message.
  await page.goto("/");
  await page.getByLabel("Fichier de personnage à importer").setInputFiles({
    name: "autre.json",
    mimeType: "application/json",
    buffer: Buffer.from('{"format":"autre"}'),
  });
  await expect(page.getByRole("alert")).toHaveText(
    "Ce fichier n'est pas un fichier de personnage Polymorphe.",
  );
});
