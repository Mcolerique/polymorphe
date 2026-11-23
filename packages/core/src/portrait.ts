/**
 * Portrait d'un personnage : une image intégrée à la fiche, sous forme de
 * « data URL » (`data:image/jpeg;base64,…`).
 *
 * L'application la réduit avant l'envoi (512 pixels de côté au plus) ; le
 * schéma borne tout de même sa taille, pour qu'une fiche ne puisse pas
 * grossir sans limite. Une chaîne vide signifie « pas de portrait ».
 */
import { z } from "zod";

/** Taille maximale du texte de l'image, en caractères (environ 375 Ko d'image). */
export const PORTRAIT_MAX_LENGTH = 500_000;

export const portraitSchema = z
  .string()
  .max(PORTRAIT_MAX_LENGTH, "Image trop lourde")
  .regex(
    /^(data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+=*)?$/,
    "Image JPEG, PNG ou WebP attendue",
  );
