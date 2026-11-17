/**
 * Effets déclaratifs communs à tous les systèmes.
 *
 * Un effet décrit ce qu'une source (trait, don, objet) change sur la fiche,
 * sous forme de données et non de code. Les cibles (`target`) sont des chaînes
 * dont le sens appartient à chaque système de jeu, qui peut aussi ajouter ses
 * propres types d'effets.
 */
import { z } from "zod";
import { isValidFormula } from "./formula.ts";
import { localizedTextSchema } from "./content.ts";

/** Un texte qui doit être une formule valide. */
export const formulaSchema = z
  .string()
  .max(200)
  .refine(isValidFormula, { message: "Formule invalide" });

/** Ajoute une valeur à une cible. Les bonus se cumulent. */
export const bonusEffectSchema = z.object({
  type: z.literal("bonus"),
  target: z.string().min(1),
  value: formulaSchema,
});

/**
 * Propose une façon de calculer la valeur de base d'une cible. Quand il y en a
 * plusieurs, le moteur garde la plus avantageuse.
 */
export const baseEffectSchema = z.object({
  type: z.literal("base"),
  target: z.string().min(1),
  value: formulaSchema,
});

/** Active une mécanique codée dans le module du système. */
export const flagEffectSchema = z.object({
  type: z.literal("flag"),
  id: z.string().min(1),
});

/** Déclare une ressource à utilisations limitées. */
export const resourceEffectSchema = z.object({
  type: z.literal("resource"),
  id: z.string().min(1),
  name: localizedTextSchema.optional(),
  max: formulaSchema,
  /** Ce qui recharge la ressource ; les valeurs possibles dépendent du système. */
  recharge: z.string().min(1),
  /**
   * Vrai pour une réserve de points dépensés par montants libres (imposition
   * des mains) : elle s'affiche en compteur, pas en cases à cocher.
   */
  pool: z.boolean().default(false),
});

/** Octroie un élément simple, non chiffré : langue, résistance, sens… */
export const grantEffectSchema = z.object({
  type: z.literal("grant"),
  kind: z.string().min(1),
  value: z.string().min(1),
});
