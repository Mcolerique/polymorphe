/**
 * Schéma d'un personnage D&D 5e : uniquement ce qui est stocké.
 *
 * On y trouve les choix du joueur et l'état de la partie. Aucune valeur
 * dérivée (modificateur, bonus de compétence, CA…) n'y figure : elles sont
 * recalculées par `compute`.
 */
import { z } from "zod";
import { portraitSchema, refSchema } from "@polymorphe/core";
import { itemEntrySchema } from "./content.ts";
import { effectSchema } from "./effects.ts";
import { ABILITIES } from "./rules.ts";

/** Version du format. À incrémenter avec une migration à chaque changement incompatible. */
export const SCHEMA_VERSION = 1;

/** Réponses aux choix d'une source, rangées par identifiant de choix. */
const choicesSchema = z.record(z.string(), z.array(z.string()));

/** Un niveau pris par le personnage. */
const levelEntrySchema = z.object({
  class: refSchema,
  /** Sous-classe, à renseigner sur le niveau où elle est choisie. */
  subclass: refSchema.optional(),
  /** Points de vie gagnés à ce niveau, hors Constitution. */
  hp: z.object({
    mode: z.enum(["average", "rolled"]),
    value: z.number().int().positive(),
  }),
  /** Réponses aux choix des aptitudes obtenues à ce niveau de classe. */
  choices: choicesSchema,
});
export type LevelEntry = z.infer<typeof levelEntrySchema>;

/** Un objet possédé. */
const itemInstanceSchema = z.object({
  /** Identifiant propre à cet exemplaire dans l'inventaire. */
  instanceId: z.string().min(1),
  ref: refSchema,
  quantity: z.number().int().nonnegative(),
  equipped: z.boolean(),
  attuned: z.boolean(),
  /** `instanceId` du contenant (sac, monture), le cas échéant. */
  containerId: z.string().optional(),
  customName: z.string().optional(),
  notes: z.string().optional(),
});
export type ItemInstance = z.infer<typeof itemInstanceSchema>;

/**
 * Un sort connu ou préparé, rattaché à ce qui le donne : une classe, un objet
 * (baguette, anneau), un don, une race, ou une provenance libre (« bénédiction
 * de la déesse »).
 */
const spellEntrySchema = z.object({
  spellRef: refSchema,
  source: z.discriminatedUnion("kind", [
    z.object({ kind: z.literal("class"), classId: z.string().min(1) }),
    z.object({ kind: z.enum(["item", "feat", "race"]), ref: refSchema }),
    z.object({ kind: z.literal("other"), label: z.string() }),
  ]),
  prepared: z.boolean(),
});

export type SpellEntry = z.infer<typeof spellEntrySchema>;

/** Race ou historique : une référence et les réponses à ses choix. */
const originSchema = z.object({ ref: refSchema, choices: choicesSchema });

export const characterSchema = z.object({
  schemaVersion: z.literal(SCHEMA_VERSION),
  identity: z.object({
    name: z.string(),
    /** Image du personnage, intégrée à la fiche (voir `portraitSchema`). */
    portrait: portraitSchema.optional(),
    description: z.string(),
    backstory: z.string(),
    notes: z.string(),
    // Personnalité, remplie à la création. Les personnages enregistrés avant
    // l'arrivée de ces champs n'en ont pas, d'où les valeurs par défaut.
    alignment: z.string().default(""),
    /** Traits de personnalité. */
    traits: z.string().default(""),
    ideals: z.string().default(""),
    bonds: z.string().default(""),
    flaws: z.string().default(""),
  }),
  /** Scores de base, avant tout bonus de race ou de niveau. */
  abilities: z.record(z.enum(ABILITIES), z.number().int().min(1).max(30)),
  race: originSchema.nullable(),
  /** Sous-race (nain des collines, haut-elfe…), pour les races qui en ont. */
  subrace: originSchema.nullable(),
  background: originSchema.nullable(),
  /** Un élément par niveau, dans l'ordre où ils ont été pris. */
  levels: z.array(levelEntrySchema).max(20),
  spells: z.array(spellEntrySchema),
  inventory: z.array(itemInstanceSchema),
  /**
   * Possessions notées en texte libre : ce qui ne change aucune valeur et ne
   * mérite pas une entrée de contenu (souvenirs, babioles, lettres…).
   */
  inventoryNotes: z.string().default(""),
  currency: z.object({
    pp: z.number().int().nonnegative(),
    gp: z.number().int().nonnegative(),
    ep: z.number().int().nonnegative(),
    sp: z.number().int().nonnegative(),
    cp: z.number().int().nonnegative(),
  }),
  /** Ce qui change en cours de partie. */
  state: z.object({
    hp: z.object({ current: z.number().int(), temp: z.number().int().nonnegative() }),
    /** Dés de vie dépensés, par type de dé : `{ d8: 2 }`. */
    hitDiceUsed: z.record(z.string(), z.number().int().nonnegative()),
    /** Emplacements de sorts dépensés, par niveau d'emplacement. */
    spellSlotsUsed: z.record(z.string(), z.number().int().nonnegative()),
    /** Emplacements de magie de pacte dépensés (ils se rechargent au repos court). */
    pactSlotsUsed: z.number().int().nonnegative(),
    /** Utilisations dépensées de chaque ressource. */
    resourcesUsed: z.record(z.string(), z.number().int().nonnegative()),
    deathSaves: z.object({
      successes: z.number().int().min(0).max(3),
      failures: z.number().int().min(0).max(3),
    }),
    conditions: z.array(z.string()),
    inspiration: z.boolean(),
  }),
  /**
   * Effets ajoutés à la main, hors contenu : décision du MJ, bonus divers.
   * `label` dit d'où vient l'effet et s'affiche dans le détail des calculs.
   */
  customEffects: z.array(z.object({ label: z.string(), effect: effectSchema })),
  /** Valeurs forcées : remplacent le résultat du calcul pour une cible chiffrée. */
  overrides: z.array(z.object({ target: z.string().min(1), value: z.number() })),
  /**
   * Objets créés pour ce personnage, absents du contenu. Ils se présentent
   * comme des entrées de contenu ordinaires (identifiant `item:homebrew-…`) :
   * le calcul les retrouve comme les autres, et ils pourront être publiés dans
   * le workshop plus tard. Les personnages enregistrés avant leur arrivée n'ont
   * pas ce champ, d'où la valeur par défaut.
   */
  homebrew: z.array(itemEntrySchema).default([]),
});
export type Dnd5eCharacter = z.infer<typeof characterSchema>;

/** Crée un personnage vierge : niveau 0, toutes les caractéristiques à 10. */
export function createCharacter(): Dnd5eCharacter {
  return {
    schemaVersion: SCHEMA_VERSION,
    identity: {
      name: "",
      description: "",
      backstory: "",
      notes: "",
      alignment: "",
      traits: "",
      ideals: "",
      bonds: "",
      flaws: "",
    },
    abilities: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 },
    race: null,
    subrace: null,
    background: null,
    levels: [],
    spells: [],
    inventory: [],
    inventoryNotes: "",
    currency: { pp: 0, gp: 0, ep: 0, sp: 0, cp: 0 },
    state: {
      hp: { current: 0, temp: 0 },
      hitDiceUsed: {},
      spellSlotsUsed: {},
      pactSlotsUsed: 0,
      resourcesUsed: {},
      deathSaves: { successes: 0, failures: 0 },
      conditions: [],
      inspiration: false,
    },
    customEffects: [],
    overrides: [],
    homebrew: [],
  };
}
