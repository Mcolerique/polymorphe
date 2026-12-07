/** Choix de la langue de l'interface, mémorisé d'un chargement à l'autre. */
import { expect, test } from "@playwright/test";

test("passe l'interface en anglais puis revient au français", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("radio", { name: "EN" }).click();
  await expect(page.getByText("Your characters")).toBeVisible();
  await page.reload();
  await expect(page.getByText("Your characters")).toBeVisible();

  await page.getByRole("radio", { name: "FR" }).click();
  await expect(page.getByText("Vos personnages")).toBeVisible();
});

test("compte en pieds en anglais et en mètres en français, sur la fiche D&D", async ({ page }) => {
  // Un elfe : 30 pieds de vitesse, soit 9 mètres.
  const blank = await (
    await page.request.post("/api/characters", { data: { systemId: "dnd5e" } })
  ).json();
  const data = {
    ...blank.character.data,
    race: { ref: { id: "race:elf", revision: 1 }, choices: {} },
  };
  const { character } = await (
    await page.request.post("/api/characters", { data: { systemId: "dnd5e", data } })
  ).json();
  await page.goto(`/characters/${character.id}`);
  await expect(page.getByText("9 m", { exact: true })).toBeVisible();
  await page.getByRole("radio", { name: "EN" }).click();
  await expect(page.getByText("30 ft", { exact: true })).toBeVisible();
  await page.getByRole("radio", { name: "FR" }).click();
  await expect(page.getByText("9 m", { exact: true })).toBeVisible();
});
