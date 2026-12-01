/**
 * Schéma d'un personnage Avatar Legends : uniquement ce qui est stocké.
 *
 * Les choix du joueur (livret, manœuvres, techniques, évolutions) et l'état
 * de la partie (équilibre, fatigue, états, statuts, progression). Les
 * caractéristiques et les malus sont recalculés par `compute`.
 */
import { z } from "zod";
import { portraitSchema, refSchema } from "@polymorphe/core";
import {
  ADVANCEMENTS,
  BACKGROUNDS,
  BALANCE_LIMIT,
  CONDITION_IDS,
  FATIGUE_MAX,
  GROWTH_PER_ADVANCEMENT,
  MASTERY_LEVELS,
  STATS,
  STATUSES,
  TRAININGS,
} from "./rules.ts";

/** Version du format. À incrémenter avec une migration à chaque changement incompatible. */
export const SCHEMA_VERSION = 1;

const balanceValue = z.number().int().min(-BALANCE_LIMIT).max(BALANCE_LIMIT);

/** Une case ou un compteur libre de la particularité du livret. */
const featureBoxSchema = z.object({
  id: z.string().min(1),
  label: z.string(),
  max: z.number().int().min(1).max(20),
  value: z.number().int().min(0).max(20),
});
export type FeatureBox = z.infer<typeof featureBoxSchema>;

export const characterSchema = z.object({
  schemaVersion: z.literal(SCHEMA_VERSION),
  identity: z.object({
    name: z.string(),
    /** Image du personnage, intégrée à la fiche (voir `portraitSchema`). */
    portrait: portraitSchema.optional(),
    look: z.string(),
    hometown: z.string(),
    demeanor: z.string(),
    fightingStyle: z.string(),
    history: z.string(),
    connections: z.string(),
    notes: z.string(),
  }),
  backgrounds: z.array(z.enum(BACKGROUNDS)),
  trainings: z.array(z.enum(TRAININGS)),
  playbook: refSchema.nullable(),
  /** Le +1 de la création, sur la caractéristique choisie. */
  statBoost: z.enum(STATS).nullable(),
  /**
   * Équilibre : positif vers le premier principe du livret, négatif vers le
   * second. Le centre est la position à laquelle l'équilibre revient.
   */
  balance: z.object({ value: balanceValue, center: balanceValue }),
  /** Manœuvres prises : celles du livret, ou d'un autre livret. */
  moves: z.array(z.object({ playbook: refSchema, moveId: z.string().min(1) })),
  techniques: z.array(z.object({ ref: refSchema, mastery: z.enum(MASTERY_LEVELS) })),
  /** Évolutions prises, dans l'ordre. `stat` précise la caractéristique augmentée. */
  advancements: z.array(
    z.object({
      kind: z.enum(ADVANCEMENTS),
      stat: z.enum(STATS).optional(),
      note: z.string().optional(),
    }),
  ),
  /** Particularité du livret : notes libres et cases ou compteurs. */
  feature: z.object({ notes: z.string(), boxes: z.array(featureBoxSchema) }),
  state: z.object({
    fatigue: z.number().int().min(0).max(FATIGUE_MAX),
    conditions: z.array(z.enum(CONDITION_IDS)),
    statuses: z.array(z.enum(STATUSES)),
    /** Cases de progression cochées depuis la dernière évolution. */
    growth: z.number().int().min(0).max(GROWTH_PER_ADVANCEMENT),
    /**
     * L'équilibre a dépassé une extrémité de la jauge : le personnage a perdu
     * l'équilibre, jusqu'à ce qu'il reprenne le contrôle.
     */
    balanceLost: z.boolean().default(false),
    /** Moments d'équilibre déjà utilisés. */
    momentsUsed: z.number().int().min(0).default(0),
  }),
  /** Valeurs forcées : remplacent le résultat du calcul pour une cible chiffrée. */
  overrides: z.array(z.object({ target: z.string().min(1), value: z.number() })),
});
export type AvatarCharacter = z.infer<typeof characterSchema>;

/** Crée un personnage vierge, sans livret. */
export function createCharacter(): AvatarCharacter {
  return {
    schemaVersion: SCHEMA_VERSION,
    identity: {
      name: "",
      look: "",
      hometown: "",
      demeanor: "",
      fightingStyle: "",
      history: "",
      connections: "",
      notes: "",
    },
    backgrounds: [],
    trainings: [],
    playbook: null,
    statBoost: null,
    balance: { value: 0, center: 0 },
    moves: [],
    techniques: [],
    advancements: [],
    feature: { notes: "", boxes: [] },
    state: {
      fatigue: 0,
      conditions: [],
      statuses: [],
      growth: 0,
      balanceLost: false,
      momentsUsed: 0,
    },
    overrides: [],
  };
}
