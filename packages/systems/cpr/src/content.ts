/**
 * Schéma du contenu Cyberpunk RED : armes, armures, cyberimplants,
 * équipement, et les modèles de PNJ du MJ.
 *
 * Aucun contenu du livre n'est livré avec l'application : les entrées sont
 * saisies dans le workshop ou importées depuis un pack local.
 */
import { z } from "zod";
import { contentEntryBaseSchema, localizedTextSchema, portraitSchema } from "@polymorphe/core";
import { effectSchema } from "./effects.ts";
import { CYBERWARE_CATEGORIES, SKILLS, STATS } from "./rules.ts";

/** Des dés, avec un éventuel modificateur : `2d6`, `1d6+2`. */
export const diceSchema = z
  .string()
  .regex(/^\d+d\d+([+-]\d+)?$/, "Dés attendus, par exemple 2d6 ou 1d6+2");

/** Champs communs à tout ce qui s'achète. */
const common = {
  /** Prix en eurodollars. */
  price: z.number().int().nonnegative().default(0),
  description: localizedTextSchema.optional(),
};

const weaponSchema = contentEntryBaseSchema.extend({
  type: z.literal("weapon"),
  data: z.object({
    ...common,
    /** Famille d'arme (`medium_pistol`, `heavy_melee`…), pour l'affichage et la recherche. */
    weaponType: z.string().optional(),
    /** Compétence utilisée pour attaquer. */
    skill: z.enum(SKILLS),
    damage: diceSchema,
    /** Cadence de tir (CdT) : attaques par action. */
    rof: z.number().int().min(1).max(5).default(1),
    hands: z.union([z.literal(1), z.literal(2)]).default(1),
    concealable: z.boolean().default(false),
    /** Chargeur standard ; absent pour une arme de mêlée. */
    magazine: z.number().int().positive().optional(),
    /** Type de munitions : `medium_pistol`, `arrow`… */
    ammo: z.string().optional(),
    /** Multiplicateur maximum du tir automatique, s'il est possible. */
    autofire: z.number().int().positive().optional(),
    suppressive: z.boolean().default(false),
    quality: z.enum(["poor", "standard", "excellent"]).default("standard"),
    /** Bonus fixe au jet d'attaque (arme d'excellente qualité, lien smartgun…). */
    attackBonus: z.number().int().default(0),
    /** Autres particularités, en texte libre : `explosion`, `chevrotine`… */
    traits: z.array(z.string()).default([]),
  }),
});

const armorSchema = contentEntryBaseSchema.extend({
  type: z.literal("armor"),
  data: z.object({
    ...common,
    /** Emplacement protégé ; un bouclier se tient à la main. */
    location: z.enum(["head", "body", "shield"]),
    /** Pouvoir d'arrêt (PA) ; pour un bouclier, ses points de santé. */
    sp: z.number().int().nonnegative().max(50),
    /** Malus à RÉF, DEX et MOUV quand l'armure est portée. */
    penalty: z.number().int().nonnegative().max(10).default(0),
  }),
});

const cyberwareSchema = contentEntryBaseSchema.extend({
  type: z.literal("cyberware"),
  data: z.object({
    ...common,
    category: z.enum(CYBERWARE_CATEGORIES),
    /** Où l'implant se pose : boutique, centre médical ou hôpital. */
    install: z.enum(["mall", "clinic", "hospital"]).default("mall"),
    /**
     * Perte d'Humanité : la valeur fixe sert à la création de personnage, les
     * dés ensuite (`7` ou `2d6`).
     */
    humanityLoss: z.object({
      fixed: z.number().int().nonnegative(),
      dice: diceSchema.optional(),
    }),
    /** Implant de base (câblage neural, cyberœil…) : il offre des emplacements. */
    foundation: z.boolean().default(false),
    /** Emplacements d'options offerts par un implant de base. */
    slots: z.number().int().nonnegative().default(0),
    /** Option qui doit se poser dans un implant de base de la même catégorie. */
    requiresFoundation: z.boolean().default(false),
    /** Emplacements occupés dans l'implant de base. */
    slotCost: z.number().int().positive().default(1),
    /** Se pose par paire (deux yeux, deux oreilles…) pour fonctionner. */
    paired: z.boolean().default(false),
    effects: z.array(effectSchema).default([]),
  }),
});

const gearSchema = contentEntryBaseSchema.extend({
  type: z.literal("gear"),
  data: z.object({ ...common }),
});

/** Une arme d'un PNJ, en résumé : son nom, ses dégâts et sa cadence. */
export const npcWeaponSchema = z.object({
  name: z.string().min(1),
  damage: diceSchema,
  rof: z.number().int().min(1).max(5).default(1),
  /** Particularités : munitions, tir automatique… */
  notes: z.string().optional(),
});

/**
 * Un modèle de PNJ : le bloc de statistiques dont le MJ se sert en partie.
 * Pas de règles de création : tout se saisit tel quel, comme dans le livre.
 */
const npcSchema = contentEntryBaseSchema.extend({
  type: z.literal("npc"),
  data: z.object({
    description: localizedTextSchema.optional(),
    /** Image facultative, intégrée comme les portraits. */
    image: portraitSchema.optional(),
    /** Rôle ou catégorie, en texte libre : « Solo », « Boosterganger »… */
    role: z.string().optional(),
    stats: z.record(z.enum(STATS), z.number().int().min(0).max(20)),
    hitPoints: z.number().int().positive(),
    /** Base des compétences utiles (caractéristique + niveau), comme dans le livre. */
    skills: z.partialRecord(z.enum(SKILLS), z.number().int().min(0).max(40)).default({}),
    /** Pouvoir d'arrêt de l'armure portée, à la tête et au corps. */
    armor: z.object({
      head: z.number().int().nonnegative().max(50).default(0),
      body: z.number().int().nonnegative().max(50).default(0),
    }),
    weapons: z.array(npcWeaponSchema).default([]),
    /** Cyberimplants, en texte libre. */
    cyberware: z.array(z.string()).default([]),
    /** Équipement, en texte libre. */
    gear: z.array(z.string()).default([]),
  }),
});

export const contentEntrySchema = z.discriminatedUnion("type", [
  weaponSchema,
  armorSchema,
  cyberwareSchema,
  gearSchema,
  npcSchema,
]);
export type CprContentEntry = z.infer<typeof contentEntrySchema>;
/** Une entrée telle qu'on l'écrit, avant application des valeurs par défaut. */
export type CprContentInput = z.input<typeof contentEntrySchema>;

/** Une entrée de contenu d'un type précis. */
export type EntryOf<Type extends CprContentEntry["type"]> = Extract<
  CprContentEntry,
  { type: Type }
>;

/** Types d'entrées qui vont dans l'inventaire (les implants ont leur propre liste). */
export const INVENTORY_TYPES = ["weapon", "armor", "gear"] as const;
