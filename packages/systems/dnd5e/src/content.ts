/**
 * Schémas du contenu D&D 5e : ce que contient une race, une classe, un objet…
 *
 * Toutes les sources de règles partagent la même brique, la capacité
 * (`Feature`) : une liste d'effets fixes et une liste de choix à faire.
 */
import { z } from "zod";
import { contentEntryBaseSchema, localizedTextSchema } from "@polymorphe/core";
import { effectSchema } from "./effects.ts";
import { ABILITIES, CASTER_PROGRESSIONS } from "./rules.ts";

/**
 * Un choix laissé au joueur. Le contenu décrit le choix, le personnage ne
 * stocke que les réponses.
 *
 * Chaque réponse produit les effets du modèle `effects`, où le texte `$choice`
 * est remplacé par la réponse. Exemple, pour l'expertise :
 * `{ type: "proficiency", target: "skill:$choice", level: "expertise" }`.
 */
export const choiceSchema = z.object({
  /** Unique au sein de l'entrée de contenu. */
  id: z.string().min(1),
  name: localizedTextSchema.optional(),
  /** Nombre de réponses attendues. */
  count: z.number().int().positive(),
  /** Réponses proposées. Absent : saisie libre. */
  options: z.array(z.string()).optional(),
  /** Vrai si une même réponse peut être donnée plusieurs fois (+2 à une caractéristique). */
  repeatable: z.boolean().default(false),
  effects: z.array(effectSchema).default([]),
});
export type Choice = z.infer<typeof choiceSchema>;

/** Une capacité : trait racial, aptitude de classe, etc. */
export const featureSchema = z.object({
  /** Unique au sein de l'entrée de contenu. */
  id: z.string().min(1),
  name: localizedTextSchema,
  /**
   * Niveau d'obtention : niveau dans la classe pour une aptitude de classe ou
   * de sous-classe, niveau total du personnage pour le reste.
   */
  level: z.number().int().min(1).max(20).default(1),
  /**
   * Réservé aux aptitudes de classe de niveau 1 :
   * - `starting` : seulement si c'est la première classe du personnage
   * - `multiclass` : seulement si la classe a été prise en multiclassage
   */
  only: z.enum(["starting", "multiclass"]).optional(),
  effects: z.array(effectSchema).default([]),
  choices: z.array(choiceSchema).default([]),
});
export type Feature = z.infer<typeof featureSchema>;

/** Capacité de lanceur de sorts d'une classe ou d'une sous-classe. */
const spellcastingSchema = z.object({
  ability: z.enum(ABILITIES),
  progression: z.enum(CASTER_PROGRESSIONS),
});

const raceSchema = contentEntryBaseSchema.extend({
  type: z.literal("race"),
  data: z.object({
    /** Vitesse de déplacement, en pieds. */
    speed: z.number().int().nonnegative().default(30),
    features: z.array(featureSchema).default([]),
  }),
});

const backgroundSchema = contentEntryBaseSchema.extend({
  type: z.literal("background"),
  data: z.object({ features: z.array(featureSchema).default([]) }),
});

const classSchema = contentEntryBaseSchema.extend({
  type: z.literal("class"),
  data: z.object({
    /** Nombre de faces du dé de vie : 6, 8, 10 ou 12. */
    hitDie: z.number().int().positive(),
    spellcasting: spellcastingSchema.optional(),
    features: z.array(featureSchema).default([]),
  }),
});

const subclassSchema = contentEntryBaseSchema.extend({
  type: z.literal("subclass"),
  data: z.object({
    /** Identifiant de la classe parente : `class:bard`. */
    classId: z.string().min(1),
    /** Pour les sous-classes qui donnent accès à la magie (chevalier occulte). */
    spellcasting: spellcastingSchema.optional(),
    features: z.array(featureSchema).default([]),
  }),
});

/** Champs communs à tous les objets. */
const itemCommon = {
  /** Poids unitaire, en livres. */
  weight: z.number().nonnegative().default(0),
  requiresAttunement: z.boolean().default(false),
  /** Effets actifs tant que l'objet est équipé (et harmonisé s'il le demande). */
  effects: z.array(effectSchema).default([]),
};

/** Format d'un jet de dés de dégâts : `1d4`, `2d6`. */
const diceSchema = z.string().regex(/^\d+d\d+$/, "Dés attendus, par exemple 1d8");

const itemSchema = contentEntryBaseSchema.extend({
  type: z.literal("item"),
  data: z.discriminatedUnion("kind", [
    z.object({
      kind: z.literal("weapon"),
      category: z.enum(["simple", "martial"]),
      ranged: z.boolean().default(false),
      damage: z.object({ dice: diceSchema, type: z.string().min(1) }),
      /** Propriétés de l'arme : `finesse`, `reach`, `light`… */
      properties: z.array(z.string()).default([]),
      /** Bonus magique à l'attaque et aux dégâts (arme +1). */
      magicBonus: z.number().int().default(0),
      ...itemCommon,
    }),
    z.object({
      kind: z.literal("armor"),
      category: z.enum(["light", "medium", "heavy"]),
      /** CA de base de l'armure. */
      ac: z.number().int().positive(),
      /** Plafond du modificateur de Dextérité ajouté. Absent : pas de plafond. */
      dexCap: z.number().int().nonnegative().optional(),
      ...itemCommon,
    }),
    z.object({
      kind: z.literal("shield"),
      /** Bonus à la CA. */
      ac: z.number().int().positive().default(2),
      ...itemCommon,
    }),
    z.object({ kind: z.literal("gear"), ...itemCommon }),
  ]),
});

/** Une entrée de contenu D&D 5e, tous types confondus. */
export const contentEntrySchema = z.discriminatedUnion("type", [
  raceSchema,
  backgroundSchema,
  classSchema,
  subclassSchema,
  itemSchema,
]);
export type Dnd5eContentEntry = z.infer<typeof contentEntrySchema>;
/** Une entrée telle qu'on l'écrit, avant application des valeurs par défaut. */
export type Dnd5eContentInput = z.input<typeof contentEntrySchema>;

/** Une entrée de contenu d'un type précis. */
export type EntryOf<Type extends Dnd5eContentEntry["type"]> = Extract<
  Dnd5eContentEntry,
  { type: Type }
>;
