/**
 * Effets utilisables dans le contenu D&D 5e.
 *
 * Cibles chiffrées reconnues par le calcul (effets `bonus`) :
 *   `ability:<carac>`   score de caractéristique
 *   `save:<carac>`      jet de sauvegarde
 *   `skill:<compétence>`
 *   `passive:perception`
 *   `ac`, `hp`, `speed`, `initiative`
 *   `attack`, `damage`  toutes les attaques d'arme
 *   `spell-dc`, `spell-attack`
 *   `resource:<id>`     maximum d'une ressource
 *
 * Cibles des effets `base` : `ac` et `speed`.
 *
 * Cibles de maîtrise (effets `proficiency`) : `save:<carac>`,
 * `skill:<compétence>`, `weapon:<arme ou catégorie>`, `armor:<catégorie>`,
 * `tool:<outil>`.
 *
 * Variables disponibles dans les formules : `level`, `prof`,
 * `class.<classe>.level`, puis `score.<carac>` et `mod.<carac>` une fois les
 * caractéristiques calculées (donc pas dans un bonus à `ability:<carac>`).
 */
import { z } from "zod";
import {
  baseEffectSchema,
  bonusEffectSchema,
  flagEffectSchema,
  grantEffectSchema,
  resourceEffectSchema,
} from "@polymorphe/core";

/**
 * Condition d'application d'un effet.
 * - `attuned` : l'objet qui porte l'effet est harmonisé
 * - `no_armor` : le personnage ne porte pas d'armure
 * - `no_shield` : le personnage ne porte pas de bouclier
 * - `no_armor_or_shield` : ni armure ni bouclier
 * - `armor` : le personnage porte une armure (style de combat Défense)
 */
export const whenSchema = z.enum([
  "attuned",
  "no_armor",
  "no_shield",
  "no_armor_or_shield",
  "armor",
]);
export type When = z.infer<typeof whenSchema>;

/** Champ commun ajouté à tous les effets. */
const conditional = { when: whenSchema.optional() };

/** Accorde un niveau de maîtrise. Quand plusieurs sources se recoupent, le plus fort gagne. */
export const proficiencyEffectSchema = z.object({
  type: z.literal("proficiency"),
  target: z.string().min(1),
  level: z.enum(["half", "full", "expertise"]).default("full"),
  ...conditional,
});

/** Un effet de contenu 5e. */
export const effectSchema = z.discriminatedUnion("type", [
  bonusEffectSchema.extend(conditional),
  baseEffectSchema.extend(conditional),
  flagEffectSchema.extend(conditional),
  resourceEffectSchema.extend(conditional),
  grantEffectSchema.extend(conditional),
  proficiencyEffectSchema,
]);
export type Effect = z.infer<typeof effectSchema>;

/**
 * Mécaniques codées dans le moteur, activées par un effet `flag`.
 * - `jack-of-all-trades` : demi-maîtrise à tous les tests de caractéristique
 *   sans maîtrise, initiative comprise.
 */
export const FLAGS = ["jack-of-all-trades"] as const;
export type Flag = (typeof FLAGS)[number];

/** Recharges reconnues pour une ressource. */
export const RECHARGES = ["short_rest", "long_rest", "dawn", "never"] as const;
