/**
 * Téléphone : la fiche s'ouvre en consultation (seules les valeurs de partie
 * se modifient), le mode complet se force, et le workshop est remplacé par un
 * message.
 */
import { expect, test } from "@playwright/test";

// Largeur d'un téléphone courant.
test.use({ viewport: { width: 375, height: 812 } });

test("consultation sur téléphone, mode complet à la demande", async ({ page }) => {
  // Un personnage vide suffit : on regarde ce qui se modifie, pas ce qu'il contient.
  const response = await page.request.post("/api/characters", { data: { systemId: "dnd5e" } });
  const { character } = (await response.json()) as { character: { id: string } };
  await page.goto(`/characters/${character.id}`);

  await expect(
    page.getByText("Consultation : seules les valeurs de partie se modifient."),
  ).toBeVisible();
  // Le nom se lit sans se modifier ; les PV restent modifiables.
  await expect(page.getByRole("textbox", { name: "Nom du personnage" })).toHaveAttribute(
    "readonly",
    "",
  );
  await expect(page.getByRole("spinbutton", { name: "Points de vie actuels" })).toBeEditable();
  // La construction et la montée de niveau n'ont pas lieu d'être sur téléphone.
  await expect(page.getByRole("tab", { name: "Construction" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Monter de niveau" })).toHaveCount(0);

  // Le mode complet rend tout, et il est mémorisé.
  await page.getByRole("button", { name: "Mode complet" }).click();
  await expect(page.getByRole("tab", { name: "Construction" })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("textbox", { name: "Nom du personnage" })).toBeEditable();
  await page.getByRole("button", { name: "Consultation" }).click();
  await expect(page.getByRole("tab", { name: "Construction" })).toHaveCount(0);

  // Le workshop ne s'ouvre pas en consultation.
  await page.goto("/workshop");
  await expect(page.getByText(/demande un écran plus large/)).toBeVisible();

  // La barre allégée : déconnexion sur l'accueil, thème et administration
  // sur « Mon compte », chacun une seule fois.
  await page.goto("/");
  const nav = page.getByRole("navigation");
  await expect(nav.getByRole("button", { name: "Se déconnecter" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Se déconnecter" })).toBeVisible();
  await nav.getByRole("link", { name: "Mon compte" }).click();
  await expect(page.getByRole("radiogroup", { name: "Thème d'affichage" })).toHaveCount(1);
  await expect(page.getByRole("link", { name: "Administration" })).toHaveCount(1);
});
