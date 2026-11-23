/**
 * Schéma d'un personnage Cyberpunk RED : uniquement ce qui est stocké.
 *
 * Les choix du joueur (CARAC, niveaux de compétences, rôles, implants posés)
 * et l'état de la partie. Les valeurs dérivées (scores de compétences, PS,
 * Humanité, PA…) sont recalculées par `compute`.
 */
import { z } from "zod";
import { portraitSchema, refSchema } from "@polymorphe/core";
import { contentEntrySchema } from "./content.ts";
import { effectSchema } from "./effects.ts";
import {
  CREATION,
  MAX_LEVEL,
  ROLE_IDS,
  SIMPLE_SKILLS,
  SKILLS,
  SPECIALIZED_SKILLS,
  STATS,
  skillRule,
  type Skill,
} from "./rules.ts";

/** Version du format. À incrémenter avec une migration à chaque changement incompatible. */
export const SCHEMA_VERSION = 1;

const levelSchema = z.number().int().min(0).max(MAX_LEVEL);

/** Une compétence à précision : « Langue (japonais) », « Guide local (Watson) ». */
const specialtySchema = z.object({
  /** Identifiant propre à cette ligne. */
  id: z.string().min(1),
  skill: z.enum(SPECIALIZED_SKILLS),
  /** La précision : langue, quartier, discipline, instrument. */
  name: z.string(),
  level: levelSchema,
  /** Langue d'origine culturelle : ses premiers niveaux sont offerts à la création. */
  origin: z.boolean().optional(),
});
export type Specialty = z.infer<typeof specialtySchema>;

/** Un objet possédé : arme, armure ou équipement. */
const itemInstanceSchema = z.object({
  instanceId: z.string().min(1),
  ref: refSchema,
  quantity: z.number().int().nonnegative(),
  /** Arme en main, armure portée. */
  equipped: z.boolean(),
  /** Points de PA perdus par l'armure (ablation), réparables. */
  ablation: z.number().int().nonnegative().default(0),
  customName: z.string().optional(),
  notes: z.string().optional(),
});
export type ItemInstance = z.infer<typeof itemInstanceSchema>;

/** Un cyberimplant posé. */
const cyberwareInstanceSchema = z.object({
  instanceId: z.string().min(1),
  ref: refSchema,
  /** Humanité réellement perdue à la pose (valeur fixe ou jet de dés). */
  humanityLoss: z.number().int().nonnegative(),
  /** Implant de base qui accueille cette option (`instanceId`). */
  parentId: z.string().optional(),
  notes: z.string().optional(),
});
export type CyberwareInstance = z.infer<typeof cyberwareInstanceSchema>;

export const characterSchema = z.object({
  schemaVersion: z.literal(SCHEMA_VERSION),
  identity: z.object({
    /** Pseudo dans la Rue. */
    handle: z.string(),
    /** Nom à l'état civil. */
    name: z.string(),
    /** Image du personnage, intégrée à la fiche (voir `portraitSchema`). */
    portrait: portraitSchema.optional(),
    description: z.string(),
    /** Parcours de vie, en texte libre. */
    lifepath: z.string(),
    notes: z.string(),
  }),
  /** CARAC de base. L'EMP effective dépend aussi de l'Humanité. */
  stats: z.record(z.enum(STATS), z.number().int().min(1).max(10)),
  /** Rôles et rangs de leur capacité. Le premier est le rôle principal. */
  roles: z.array(z.object({ role: z.enum(ROLE_IDS), rank: z.number().int().min(1).max(10) })),
  /** Niveau des compétences sans précision. Absente, une compétence vaut 0. */
  skills: z.partialRecord(z.enum(SIMPLE_SKILLS), levelSchema),
  /** Compétences à précision, une ligne par précision. */
  specialties: z.array(specialtySchema),
  inventory: z.array(itemInstanceSchema),
  cyberware: z.array(cyberwareInstanceSchema),
  eurobucks: z.number().int().nonnegative(),
  /**
   * Possessions notées en texte libre : ce qui ne change aucune valeur et ne
   * mérite pas une entrée de contenu (souvenirs, babioles, contacts…).
   */
  inventoryNotes: z.string().default(""),
  /** Points d'amélioration (PAM) : gagnés en tout, et dépensés. */
  ip: z.object({
    earned: z.number().int().nonnegative(),
    spent: z.number().int().nonnegative(),
  }),
  /** Ce qui change en cours de partie. */
  state: z.object({
    hp: z.number().int(),
    /**
     * Variation d'Humanité hors implants : pertes dues aux événements
     * (négatives) et gains des thérapies (positifs).
     */
    humanityChange: z.number().int(),
    /** Points de Chance dépensés depuis le début de la session. */
    luckSpent: z.number().int().nonnegative(),
    /** Malus cumulé aux jets de sauvegarde contre la mort. */
    deathSavePenalty: z.number().int().nonnegative(),
    /** Blessures critiques en cours, en texte libre. */
    criticalInjuries: z.array(z.string()),
  }),
  /** Effets ajoutés à la main : décision du MJ, drogue, bonus divers. */
  customEffects: z.array(z.object({ label: z.string(), effect: effectSchema })),
  /** Valeurs forcées : remplacent le résultat du calcul pour une cible chiffrée. */
  overrides: z.array(z.object({ target: z.string().min(1), value: z.number() })),
  /**
   * Objets et implants créés pour ce personnage, absents du contenu. Ils se
   * présentent comme des entrées ordinaires (identifiant `weapon:homebrew-…`)
   * et peuvent être publiés dans le workshop plus tard. Les personnages
   * enregistrés avant leur arrivée n'ont pas ce champ, d'où la valeur par défaut.
   */
  homebrew: z.array(contentEntrySchema).default([]),
});
export type CprCharacter = z.infer<typeof characterSchema>;

/** Compétences de base sans précision : elles démarrent à 2. */
const BASIC_SIMPLE = SKILLS.filter(
  (skill): skill is (typeof SIMPLE_SKILLS)[number] =>
    Boolean(skillRule(skill).basic) && !skillRule(skill).specialized,
);

/**
 * Crée un personnage vierge, prêt pour la création guidée : CARAC à 6
 * (60 points sur 62), compétences de base à 2, argot à 2, guide local du
 * quartier d'origine à 2 et langue d'origine à 4. Les PS sont au maximum.
 */
export function createCharacter(): CprCharacter {
  const stats = Object.fromEntries(STATS.map((stat) => [stat, 6])) as CprCharacter["stats"];
  const skills: CprCharacter["skills"] = {};
  for (const skill of BASIC_SIMPLE) skills[skill] = CREATION.basicSkillMin;
  const specialty = (id: string, skill: Skill, level: number, origin?: true): Specialty => ({
    id,
    skill: skill as Specialty["skill"],
    name: "",
    level,
    ...(origin && { origin }),
  });
  return {
    schemaVersion: SCHEMA_VERSION,
    identity: { handle: "", name: "", description: "", lifepath: "", notes: "" },
    stats,
    roles: [],
    skills,
    specialties: [
      { ...specialty("streetslang", "language", CREATION.basicSkillMin), name: "Argot" },
      specialty("home", "local_expert", CREATION.basicSkillMin),
      specialty("native", "language", CREATION.originLanguage, true),
    ],
    inventory: [],
    cyberware: [],
    eurobucks: 0,
    inventoryNotes: "",
    ip: { earned: 0, spent: 0 },
    state: {
      // 10 + 5 × ceil((6 + 6) / 2) : PS maximum avec COR 6 et VOL 6.
      hp: 40,
      humanityChange: 0,
      luckSpent: 0,
      deathSavePenalty: 0,
      criticalInjuries: [],
    },
    customEffects: [],
    overrides: [],
    homebrew: [],
  };
}

/** Vrai pour l'identifiant d'une entrée maison : `gear:homebrew-…`. */
export function isHomebrewId(id: string): boolean {
  return /^[a-z]+:homebrew-/.test(id);
}
