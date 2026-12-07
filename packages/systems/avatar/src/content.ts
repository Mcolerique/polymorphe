/**
 * Schéma du contenu Avatar Legends : livrets (avec leurs manœuvres),
 * techniques de combat, et les modèles de PNJ du MJ.
 *
 * Aucun contenu des livres n'est livré avec l'application : les entrées sont
 * saisies dans le workshop ou importées depuis un pack local.
 */
import { z } from "zod";
import { contentEntryBaseSchema, localizedTextSchema, portraitSchema } from "@polymorphe/core";
import { effectSchema } from "./effects.ts";
import { APPROACH_IDS, BALANCE_LIMIT, STATS, TRAININGS } from "./rules.ts";

/** Une manœuvre propre à un livret. */
export const moveSchema = z.object({
  /** Identifiant dans le livret : `nobody-stops-me`. */
  id: z.string().min(1),
  name: localizedTextSchema,
  description: localizedTextSchema.optional(),
  /** Effets chiffrés, comme +1 à une caractéristique. */
  effects: z.array(effectSchema).default([]),
});
export type Move = z.infer<typeof moveSchema>;

const playbookSchema = contentEntryBaseSchema.extend({
  type: z.literal("playbook"),
  data: z.object({
    description: localizedTextSchema.optional(),
    /** Caractéristiques de départ du livret. */
    stats: z.record(z.enum(STATS), z.number().int().min(-1).max(3)),
    /** Les deux principes de l'équilibre : le premier côté positif. */
    principles: z.tuple([localizedTextSchema, localizedTextSchema]),
    /** La particularité du livret, en texte (point de repère, etc.). */
    feature: z.object({ name: localizedTextSchema, description: localizedTextSchema.optional() }),
    moves: z.array(moveSchema).default([]),
    /** Attitudes proposées : « Impatient », « Affable »… */
    demeanors: z.array(z.string()).default([]),
    historyQuestions: z.array(z.string()).default([]),
    connections: z.array(z.string()).default([]),
    momentOfBalance: localizedTextSchema.optional(),
    /** Question de progression propre au livret. */
    growthQuestion: localizedTextSchema.optional(),
  }),
});

const techniqueSchema = contentEntryBaseSchema.extend({
  type: z.literal("technique"),
  data: z.object({
    approach: z.enum(APPROACH_IDS),
    /** Entraînement requis ; `universal` : accessible à tous, `group` : technique de groupe. */
    training: z.enum([...TRAININGS, "universal", "group"]),
    /** Technique rare, à apprendre auprès d'un maître. */
    rare: z.boolean().default(false),
    description: localizedTextSchema.optional(),
  }),
});

/** Rangs d'un PNJ : mineur, majeur, maître. */
export const NPC_RANKS = ["minor", "major", "master"] as const;
export type NpcRank = (typeof NPC_RANKS)[number];

/**
 * Un modèle de PNJ : ce dont le MJ se sert en partie. Pas de calcul : le MJ
 * choisit la fatigue, les états et les techniques selon le rang.
 */
const npcSchema = contentEntryBaseSchema.extend({
  type: z.literal("npc"),
  data: z.object({
    description: localizedTextSchema.optional(),
    /** Image facultative, intégrée comme les portraits. */
    image: portraitSchema.optional(),
    rank: z.enum(NPC_RANKS),
    /** Principe du PNJ, pour les PNJ majeurs et les maîtres. */
    principle: z.string().optional(),
    /** Ce qu'il veut, en une phrase. */
    drive: z.string().optional(),
    /** Nombre de cases de fatigue. */
    fatigue: z.number().int().min(0).max(20),
    /** Équilibre de départ, de −3 à +3. */
    balance: z.number().int().min(-BALANCE_LIMIT).max(BALANCE_LIMIT).default(0),
    /**
     * États qu'il peut subir : l'identifiant d'un des cinq du jeu (`angry`),
     * ou un état inventé par le MJ, en texte libre.
     */
    conditions: z.array(z.string().trim().min(1)).default([]),
    /** Techniques saisies pour le PNJ, ou copiées d'une technique du workshop. */
    techniques: z
      .array(
        z.object({
          name: z.string().min(1),
          /** Approche de la technique, si elle sert en passe d'armes. */
          approach: z.enum(APPROACH_IDS).optional(),
          description: z.string().optional(),
        }),
      )
      .default([]),
  }),
});

export const contentEntrySchema = z.discriminatedUnion("type", [
  playbookSchema,
  techniqueSchema,
  npcSchema,
]);
export type AvatarContentEntry = z.infer<typeof contentEntrySchema>;
/** Une entrée telle qu'on l'écrit, avant application des valeurs par défaut. */
export type AvatarContentInput = z.input<typeof contentEntrySchema>;

/** Une entrée de contenu d'un type précis. */
export type EntryOf<Type extends AvatarContentEntry["type"]> = Extract<
  AvatarContentEntry,
  { type: Type }
>;
