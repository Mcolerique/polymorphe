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
