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

/** Prérequis de caractéristique : `{ ability: "cha", minimum: 13 }`. */
const abilityMinimumSchema = z.object({ ability: z.enum(ABILITIES), minimum: z.number().int() });

/**
 * Prérequis de caractéristiques : chaque élément de la liste doit être
 * rempli, et un élément l'est si l'un de ses minimums est atteint. Le
 * guerrier demande ainsi `[[Force 13, Dextérité 13]]` : l'un ou l'autre.
 */
export const prerequisitesSchema = z.array(z.array(abilityMinimumSchema)).default([]);

/** Une option de choix qui apporte ses propres effets. Pas de choix imbriqué. */
export const optionFeatureSchema = z.object({
  id: z.string().min(1),
  name: localizedTextSchema,
  description: localizedTextSchema.optional(),
  effects: z.array(effectSchema).default([]),
});

/**
 * Un choix laissé au joueur. Le contenu décrit le choix, le personnage ne
 * stocke que les réponses.
 *
 * Chaque réponse produit les effets du modèle `effects`, où le texte `$choice`
 * est remplacé par la réponse. Exemple, pour l'expertise :
 * `{ type: "proficiency", target: "$choice", level: "expertise" }` avec des
 * options comme `skill:persuasion`.
 *
 * Une réponse peut aussi apporter des capacités entières :
 * - `features` : chaque option est une petite capacité avec ses effets (styles
 *   de combat, ascendance draconique) ;
 * - `entryType` : chaque option est une entrée de contenu, par exemple un don,
 *   dont toutes les capacités s'ajoutent. La réponse s'écrit alors
 *   `identifiant@révision` (voir `entryAnswer`).
 *
 * Des choix qui partagent un même `group` sont des alternatives : en répondre
 * à un seul suffit (améliorer ses caractéristiques ou prendre un don).
 *
 * Un choix sans effets ni capacités ne fait qu'enregistrer la réponse : la
 * fiche l'affiche, le calcul n'en tient pas compte.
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
  /** Capacités apportées par chaque option ; les options sont alors leurs identifiants. */
  features: z.array(optionFeatureSchema).optional(),
  /** Type d'entrée de contenu parmi lesquelles choisir. */
  entryType: z.enum(["feat"]).optional(),
  /** Nom du groupe d'alternatives auquel ce choix appartient. */
  group: z.string().optional(),
});
export type Choice = z.infer<typeof choiceSchema>;

/** Réponse à un choix d'entrée de contenu : `feat:grappler@1`. */
export function entryAnswer(ref: { id: string; revision: number }): string {
  return `${ref.id}@${ref.revision}`;
}

/** Relit une réponse écrite par `entryAnswer`, ou `undefined` si elle est mal formée. */
export function parseEntryAnswer(answer: string): { id: string; revision: number } | undefined {
  const match = /^(.+)@(\d+)$/.exec(answer);
  if (!match?.[1] || !match[2]) return undefined;
  return { id: match[1], revision: Number(match[2]) };
}

/** Une capacité : trait racial, aptitude de classe, etc. */
export const featureSchema = z.object({
  /** Unique au sein de l'entrée de contenu. */
  id: z.string().min(1),
  name: localizedTextSchema,
  /** Texte de règles, affiché sur la fiche. */
  description: localizedTextSchema.optional(),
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
    /** Catégorie de taille : `medium`, `small`… */
    size: z.string().optional(),
    description: localizedTextSchema.optional(),
    features: z.array(featureSchema).default([]),
  }),
});

const subraceSchema = contentEntryBaseSchema.extend({
  type: z.literal("subrace"),
  data: z.object({
    /** Identifiant de la race parente : `race:dwarf`. */
    raceId: z.string().min(1),
    description: localizedTextSchema.optional(),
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
    /** Niveau de classe auquel la sous-classe se choisit. */
    subclassLevel: z.number().int().min(1).max(20).optional(),
    /** Caractéristiques requises pour prendre cette classe en multiclassage. */
    multiclassPrerequisites: prerequisitesSchema,
    features: z.array(featureSchema).default([]),
  }),
});

const subclassSchema = contentEntryBaseSchema.extend({
  type: z.literal("subclass"),
  data: z.object({
    /** Identifiant de la classe parente : `class:bard`. */
    classId: z.string().min(1),
    description: localizedTextSchema.optional(),
    /** Pour les sous-classes qui donnent accès à la magie (chevalier occulte). */
    spellcasting: spellcastingSchema.optional(),
    features: z.array(featureSchema).default([]),
  }),
});

/** Un don : ses capacités s'ajoutent quand un choix d'entrée le désigne. */
const featSchema = contentEntryBaseSchema.extend({
  type: z.literal("feat"),
  data: z.object({
    description: localizedTextSchema.optional(),
    prerequisites: prerequisitesSchema,
    features: z.array(featureSchema).default([]),
  }),
});

/** Un sort. Les durées et portées restent du texte : la fiche les affiche sans les calculer. */
const spellSchema = contentEntryBaseSchema.extend({
  type: z.literal("spell"),
  data: z.object({
    /** Niveau du sort ; 0 pour un sort mineur. */
    level: z.number().int().min(0).max(9),
    /** École de magie : `evocation`, `abjuration`… */
    school: z.string().min(1),
    castingTime: localizedTextSchema,
    range: localizedTextSchema,
    duration: localizedTextSchema,
    /** Composantes : `V`, `S`, `M`. */
    components: z.array(z.enum(["V", "S", "M"])),
    /** Composantes matérielles, quand le sort en demande. */
    material: localizedTextSchema.optional(),
    concentration: z.boolean().default(false),
    ritual: z.boolean().default(false),
    description: localizedTextSchema,
    /** Effet du sort lancé avec un emplacement de niveau supérieur. */
    higherLevels: localizedTextSchema.optional(),
    /** Classes dont la liste de sorts contient celui-ci : `class:wizard`. */
    classes: z.array(z.string()).default([]),
  }),
});

/**
 * Un objet qui peut en contenir d'autres : sac, coffre, monture, chariot…
 * Le poids de ce qu'on y range compte avec le sien, sauf exceptions.
 */
export const containerSchema = z.object({
  /** Charge maximale, en livres. Absent : pas de limite connue. */
  capacity: z.number().nonnegative().optional(),
  /** Vrai si le contenu ne pèse rien (sac sans fond). */
  weightlessContents: z.boolean().default(false),
  /**
   * Vrai si le contenant n'est pas porté par le personnage (monture, chariot,
   * coffre laissé au camp) : ni lui ni son contenu ne comptent dans sa charge.
   */
  external: z.boolean().default(false),
});
export type Container = z.infer<typeof containerSchema>;

/** Champs communs à tous les objets. */
const itemCommon = {
  /** Famille d'objet, pour le rangement et la recherche : `adventuring-gear`, `tools`… */
  category: z.string().optional(),
  description: localizedTextSchema.optional(),
  /** Poids unitaire, en livres. */
  weight: z.number().nonnegative().default(0),
  /** Prix : une quantité et une monnaie (`gp`, `sp`, `cp`…). */
  cost: z.object({ quantity: z.number().nonnegative(), unit: z.string().min(1) }).optional(),
  /** Rareté d'un objet magique : `rare`, `very-rare`… */
  rarity: z.string().optional(),
  requiresAttunement: z.boolean().default(false),
  /** Effets actifs tant que l'objet est équipé (et harmonisé s'il le demande). */
  effects: z.array(effectSchema).default([]),
  /** Présent si l'objet peut en contenir d'autres. */
  container: containerSchema.optional(),
};

/** Dés de dégâts : `1d4`, `2d6`, ou un nombre fixe (sarbacane). */
const diceSchema = z.string().regex(/^\d+(d\d+)?$/, "Dés attendus, par exemple 1d8");

export const itemEntrySchema = contentEntryBaseSchema.extend({
  type: z.literal("item"),
  data: z.discriminatedUnion("kind", [
    z.object({
      kind: z.literal("weapon"),
      ...itemCommon,
      // Pour une arme ou une armure, la catégorie est celle des règles : elle
      // remplace la famille d'objet.
      category: z.enum(["simple", "martial"]),
      ranged: z.boolean().default(false),
      /** Absent pour une arme qui n'inflige pas de dégâts (filet). */
      damage: z.object({ dice: diceSchema, type: z.string().min(1) }).optional(),
      /** Dés de dégâts à deux mains, pour une arme polyvalente. */
      versatileDice: diceSchema.optional(),
      /** Portée normale et longue, en pieds. */
      range: z
        .object({ normal: z.number().nonnegative(), long: z.number().nonnegative().optional() })
        .optional(),
      /** Propriétés de l'arme : `finesse`, `reach`, `light`… */
      properties: z.array(z.string()).default([]),
      /** Bonus magique à l'attaque et aux dégâts (arme +1). */
      magicBonus: z.number().int().default(0),
    }),
    z.object({
      kind: z.literal("armor"),
      ...itemCommon,
      category: z.enum(["light", "medium", "heavy"]),
      /** CA de base de l'armure. */
      ac: z.number().int().positive(),
      /** Plafond du modificateur de Dextérité ajouté. Absent : pas de plafond. */
      dexCap: z.number().int().nonnegative().optional(),
      /** Force minimale pour ne pas être ralenti. */
      strMinimum: z.number().int().nonnegative().optional(),
      stealthDisadvantage: z.boolean().default(false),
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
  subraceSchema,
  backgroundSchema,
  classSchema,
  subclassSchema,
  featSchema,
  spellSchema,
  itemEntrySchema,
]);
export type Dnd5eContentEntry = z.infer<typeof contentEntrySchema>;
/** Une entrée telle qu'on l'écrit, avant application des valeurs par défaut. */
export type Dnd5eContentInput = z.input<typeof contentEntrySchema>;

/** Une entrée de contenu d'un type précis. */
export type EntryOf<Type extends Dnd5eContentEntry["type"]> = Extract<
  Dnd5eContentEntry,
  { type: Type }
>;
