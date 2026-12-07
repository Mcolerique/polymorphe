/**
 * Schémas du contenu D&D 5e : ce que contient une race, une classe, un objet…
 *
 * Toutes les sources de règles partagent la même brique, la capacité
 * (`Feature`) : une liste d'effets fixes et une liste de choix à faire.
 */
import { z } from "zod";
import { contentEntryBaseSchema, localizedTextSchema, portraitSchema } from "@polymorphe/core";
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

/** Une valeur par niveau de classe, du niveau 1 au niveau 20. */
const perLevelSchema = z.array(z.number().int().nonnegative()).length(20);

/** Capacité de lanceur de sorts d'une classe ou d'une sous-classe. */
const spellcastingSchema = z.object({
  ability: z.enum(ABILITIES),
  progression: z.enum(CASTER_PROGRESSIONS),
  /** Nombre de sorts mineurs connus, par niveau de classe. */
  cantripsKnown: perLevelSchema.optional(),
  /**
   * Nombre de sorts de niveau 1 ou plus appris, par niveau de classe : sorts
   * connus (barde, ensorceleur), ou sorts inscrits au grimoire (magicien).
   * Absent pour une classe qui prépare ses sorts dans toute sa liste (clerc).
   */
  spellsKnown: perLevelSchema.optional(),
  /** Vrai si la classe choisit chaque jour ses sorts préparés (clerc, magicien…). */
  preparesSpells: z.boolean().optional(),
});
export type Spellcasting = z.infer<typeof spellcastingSchema>;

/**
 * Catégories d'objets dans lesquelles un équipement de départ laisse choisir
 * (« une arme de guerre », « un focaliseur arcanique »).
 */
export const EQUIPMENT_CATEGORIES = [
  "simple-weapon",
  "martial-weapon",
  "simple-melee-weapon",
  "martial-melee-weapon",
  "arcane-focus",
  "druidic-focus",
  "holy-symbol",
  "musical-instrument",
] as const;
export type EquipmentCategory = (typeof EQUIPMENT_CATEGORIES)[number];

/**
 * Un élément d'équipement de départ : un objet précis (`item:longsword`), ou
 * un objet à choisir dans une catégorie. `quantity` est alors le nombre
 * d'objets à choisir (« deux armes de guerre »).
 */
export const startingItemSchema = z.union([
  z.object({ item: z.string().min(1), quantity: z.number().int().positive().default(1) }),
  z.object({
    category: z.enum(EQUIPMENT_CATEGORIES),
    quantity: z.number().int().positive().default(1),
  }),
]);
export type StartingItem = z.infer<typeof startingItemSchema>;

/**
 * Équipement de départ d'une classe ou d'un historique : des objets donnés,
 * des alternatives (« (a) une cotte de mailles ou (b) une armure de cuir, un
 * arc long et 20 flèches ») et de l'argent.
 */
export const startingEquipmentSchema = z.object({
  items: z.array(startingItemSchema).default([]),
  /** Chaque choix propose au moins deux lots ; on en garde un. */
  choices: z.array(z.object({ options: z.array(z.array(startingItemSchema)).min(2) })).default([]),
  /** Pièces d'or. */
  gold: z.number().int().nonnegative().optional(),
});
export type StartingEquipment = z.infer<typeof startingEquipmentSchema>;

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
  data: z.object({
    description: localizedTextSchema.optional(),
    startingEquipment: startingEquipmentSchema.optional(),
    features: z.array(featureSchema).default([]),
  }),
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
    /** Équipement reçu quand c'est la première classe du personnage. */
    startingEquipment: startingEquipmentSchema.optional(),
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

/** Une capacité ou une action de monstre : un nom, un texte, et une attaque éventuelle. */
const monsterActionSchema = z.object({
  name: localizedTextSchema,
  description: localizedTextSchema,
  /** Présent pour une attaque : bonus au toucher et dégâts. */
  attack: z
    .object({
      bonus: z.number().int(),
      damage: z.array(z.object({ dice: z.string().min(1), type: z.string().min(1) })).default([]),
    })
    .optional(),
});
export type MonsterAction = z.infer<typeof monsterActionSchema>;

/** Distances en pieds, comme le reste du contenu. */
const feetSchema = z.number().nonnegative();

/**
 * Un monstre : son bloc de statistiques. Rien n'y est calculé par le moteur ;
 * les modificateurs se déduisent des caractéristiques à l'affichage.
 */
const monsterSchema = contentEntryBaseSchema.extend({
  type: z.literal("monster"),
  data: z.object({
    size: z.enum(["tiny", "small", "medium", "large", "huge", "gargantuan"]),
    /** Type de créature : `beast`, `dragon`… et un sous-type éventuel. */
    creatureType: z.string().min(1),
    subtype: z.string().optional(),
    alignment: z.string().default(""),
    armorClass: z.object({
      value: z.number().int().nonnegative(),
      /** Ce qui donne la CA : « armure naturelle », « armure de cuir, bouclier ». */
      note: z.string().optional(),
    }),
    hitPoints: z.object({
      average: z.number().int().positive(),
      /** Formule de dés : `2d6`, `18d10 + 36`. */
      dice: z.string().optional(),
    }),
    speed: z.object({
      walk: feetSchema.default(30),
      fly: feetSchema.optional(),
      swim: feetSchema.optional(),
      climb: feetSchema.optional(),
      burrow: feetSchema.optional(),
      /** Vrai si le monstre peut faire du vol stationnaire. */
      hover: z.boolean().default(false),
    }),
    abilities: z.record(z.enum(ABILITIES), z.number().int().min(1).max(30)),
    /** Bonus de sauvegarde maîtrisés, par caractéristique. */
    saves: z.partialRecord(z.enum(ABILITIES), z.number().int()).default({}),
    /** Bonus de compétence maîtrisés, par compétence (`stealth`). */
    skills: z.record(z.string(), z.number().int()).default({}),
    damageVulnerabilities: z.array(z.string()).default([]),
    damageResistances: z.array(z.string()).default([]),
    damageImmunities: z.array(z.string()).default([]),
    conditionImmunities: z.array(z.string()).default([]),
    senses: z.object({
      darkvision: feetSchema.optional(),
      blindsight: feetSchema.optional(),
      tremorsense: feetSchema.optional(),
      truesight: feetSchema.optional(),
      passivePerception: z.number().int(),
    }),
    languages: z.string().default(""),
    /** Facteur de puissance : `0`, `1/8`, `1/4`, `1/2`, puis `1` à `30`. */
    challenge: z
      .string()
      .regex(/^(0|1\/8|1\/4|1\/2|[1-9]|[12][0-9]|30)$/, "Facteur de puissance invalide"),
    xp: z.number().int().nonnegative(),
    description: localizedTextSchema.optional(),
    /** Image du monstre, facultative : une image intégrée, comme les portraits. */
    image: portraitSchema.optional(),
    traits: z.array(monsterActionSchema).default([]),
    actions: z.array(monsterActionSchema).default([]),
    bonusActions: z.array(monsterActionSchema).default([]),
    reactions: z.array(monsterActionSchema).default([]),
    legendaryActions: z.array(monsterActionSchema).default([]),
  }),
});

/** Bonus de maîtrise d'un monstre selon son facteur de puissance. */
export function monsterProficiency(challenge: string): number {
  const [numerator = 0, denominator = 1] = challenge.split("/").map(Number);
  const value = numerator / denominator;
  return value < 5 ? 2 : 2 + Math.floor((value - 1) / 4);
}

/** Points d'expérience habituels pour chaque facteur de puissance. */
export const CHALLENGE_XP: Record<string, number> = {
  "0": 10,
  "1/8": 25,
  "1/4": 50,
  "1/2": 100,
  "1": 200,
  "2": 450,
  "3": 700,
  "4": 1100,
  "5": 1800,
  "6": 2300,
  "7": 2900,
  "8": 3900,
  "9": 5000,
  "10": 5900,
  "11": 7200,
  "12": 8400,
  "13": 10000,
  "14": 11500,
  "15": 13000,
  "16": 15000,
  "17": 18000,
  "18": 20000,
  "19": 22000,
  "20": 25000,
  "21": 33000,
  "22": 41000,
  "23": 50000,
  "24": 62000,
  "25": 75000,
  "26": 90000,
  "27": 105000,
  "28": 120000,
  "29": 135000,
  "30": 155000,
};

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
  monsterSchema,
]);
export type Dnd5eContentEntry = z.infer<typeof contentEntrySchema>;
/** Une entrée telle qu'on l'écrit, avant application des valeurs par défaut. */
export type Dnd5eContentInput = z.input<typeof contentEntrySchema>;

/** Une entrée de contenu d'un type précis. */
export type EntryOf<Type extends Dnd5eContentEntry["type"]> = Extract<
  Dnd5eContentEntry,
  { type: Type }
>;

export type ItemEntry = EntryOf<"item">;

/** Indique si un objet appartient à une catégorie d'équipement de départ. */
export function inEquipmentCategory(item: ItemEntry, category: EquipmentCategory): boolean {
  const { data } = item;
  switch (category) {
    case "simple-weapon":
    case "martial-weapon":
      return data.kind === "weapon" && `${data.category}-weapon` === category;
    case "simple-melee-weapon":
    case "martial-melee-weapon":
      return data.kind === "weapon" && !data.ranged && `${data.category}-melee-weapon` === category;
    case "arcane-focus":
      return data.category === "arcane-foci";
    case "druidic-focus":
      return data.category === "druidic-foci";
    case "holy-symbol":
      return data.category === "holy-symbols";
    case "musical-instrument":
      return data.category === "musical-instrument";
  }
}
