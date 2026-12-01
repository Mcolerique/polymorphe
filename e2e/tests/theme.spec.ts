/** Thème d'affichage : choix mémorisé, et ambiance du jeu sur ses pages. */
import { expect, test } from "@playwright/test";

test("passe en sombre, le garde au rechargement, et prend l'ambiance du jeu", async ({ page }) => {
  await page.goto("/");
  const html = page.locator("html");
  await page.getByRole("radio", { name: "Sombre" }).click();
  await expect(html).toHaveAttribute("data-theme", "dark");
  await page.reload();
  await expect(html).toHaveAttribute("data-theme", "dark");

  // L'assistant de création porte le thème de son jeu, l'accueil le thème commun.
  await page.goto("/characters/new/cpr");
  await expect(html).toHaveAttribute("data-system", "cpr");
  await page.goto("/");
  await expect(html).not.toHaveAttribute("data-system", /.+/);

  await page.getByRole("radio", { name: "Clair" }).click();
  await expect(html).toHaveAttribute("data-theme", "light");
});
