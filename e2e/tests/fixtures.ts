/**
 * Données communes aux tests : le compte administrateur de la base de test,
 * et quelques actions répétées.
 */
import { expect, type Page } from "@playwright/test";

/** Compte créé par le projet « setup », uniquement dans la base de test. */
export const ADMIN = {
  username: "Admin",
  email: "admin@example.test",
  password: "mot-de-passe-de-test",
};

/** Attend que la fiche ait tout enregistré (sauvegarde automatique). */
export async function waitForSave(page: Page): Promise<void> {
  await expect(page.getByText("Enregistré", { exact: true })).toBeVisible({ timeout: 10_000 });
}
