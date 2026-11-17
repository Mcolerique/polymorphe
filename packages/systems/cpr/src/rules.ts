/**
 * Règles de base de Cyberpunk RED : caractéristiques, compétences, rôles et
 * barèmes. Uniquement des données mécaniques ; les libellés affichés sont
 * traduits par l'interface.
 */

/**
 * Les dix caractéristiques (CARAC) :
 * INT, RÉF, DEX, TECH, PRES (cool), VOL (will), CHA (chance, luck), MOUV,
 * COR (body) et EMP.
 */
export const STATS = [
  "int",
  "ref",
  "dex",
  "tech",
  "cool",
  "will",
  "luck",
  "move",
  "body",
  "emp",
] as const;
export type Stat = (typeof STATS)[number];

/** Catégories de compétences, dans l'ordre de la feuille de personnage. */
export const SKILL_CATEGORIES = [
  "awareness",
  "body",
  "control",
  "education",
  "fighting",
  "performance",
  "ranged",
  "social",
  "technique",
] as const;
export type SkillCategory = (typeof SKILL_CATEGORIES)[number];

/** Description mécanique d'une compétence. */
export type SkillRule = {
  stat: Stat;
  category: SkillCategory;
  /** Compétence (x2) : chaque niveau coûte double, à la création comme en PAM. */
  difficult?: true;
  /** Compétence de base : au moins 2 à la création. */
  basic?: true;
  /**
   * Compétence à précision (langue, guide local, art martial…) : le personnage
   * peut en avoir plusieurs, chacune avec son propre niveau.
   */
  specialized?: true;
};

/** Toutes les compétences du livre de base. */
export const SKILL_RULES = {
  // Vigilance
  concentration: { stat: "will", category: "awareness", basic: true },
  conceal_reveal_object: { stat: "int", category: "awareness" },
  lip_reading: { stat: "int", category: "awareness" },
  perception: { stat: "int", category: "awareness", basic: true },
  tracking: { stat: "int", category: "awareness" },
  // Corps
  athletics: { stat: "dex", category: "body", basic: true },
  contortionist: { stat: "dex", category: "body" },
  dance: { stat: "dex", category: "body" },
  endurance: { stat: "will", category: "body" },
  resist_torture_drugs: { stat: "will", category: "body" },
  stealth: { stat: "dex", category: "body", basic: true },
  // Contrôle
  drive_land_vehicle: { stat: "ref", category: "control" },
  pilot_air_vehicle: { stat: "ref", category: "control", difficult: true },
  pilot_sea_vehicle: { stat: "ref", category: "control" },
  riding: { stat: "ref", category: "control" },
  // Éducation
  accounting: { stat: "int", category: "education" },
  animal_handling: { stat: "int", category: "education" },
  bureaucracy: { stat: "int", category: "education" },
  business: { stat: "int", category: "education" },
  composition: { stat: "int", category: "education" },
  criminology: { stat: "int", category: "education" },
  cryptography: { stat: "int", category: "education" },
  deduction: { stat: "int", category: "education" },
  education: { stat: "int", category: "education", basic: true },
  gamble: { stat: "int", category: "education" },
  language: { stat: "int", category: "education", basic: true, specialized: true },
  library_search: { stat: "int", category: "education" },
  local_expert: { stat: "int", category: "education", basic: true, specialized: true },
  science: { stat: "int", category: "education", specialized: true },
  tactics: { stat: "int", category: "education" },
  wilderness_survival: { stat: "int", category: "education" },
  // Combat
  brawling: { stat: "dex", category: "fighting", basic: true },
  evasion: { stat: "dex", category: "fighting", basic: true },
  martial_arts: { stat: "dex", category: "fighting", difficult: true, specialized: true },
  melee_weapon: { stat: "dex", category: "fighting" },
  // Représentation
  acting: { stat: "cool", category: "performance" },
  play_instrument: { stat: "tech", category: "performance", specialized: true },
  // Tir
  archery: { stat: "ref", category: "ranged" },
  autofire: { stat: "ref", category: "ranged", difficult: true },
  handgun: { stat: "ref", category: "ranged" },
  heavy_weapons: { stat: "ref", category: "ranged", difficult: true },
  shoulder_arms: { stat: "ref", category: "ranged" },
  // Sociabilité
  bribery: { stat: "cool", category: "social" },
  conversation: { stat: "emp", category: "social", basic: true },
  human_perception: { stat: "emp", category: "social", basic: true },
  interrogation: { stat: "cool", category: "social" },
  persuasion: { stat: "cool", category: "social", basic: true },
  personal_grooming: { stat: "cool", category: "social" },
  streetwise: { stat: "cool", category: "social" },
  trading: { stat: "cool", category: "social" },
  wardrobe_style: { stat: "cool", category: "social" },
  // Technique
  air_vehicle_tech: { stat: "tech", category: "technique" },
  basic_tech: { stat: "tech", category: "technique" },
  cybertech: { stat: "tech", category: "technique" },
  demolitions: { stat: "tech", category: "technique", difficult: true },
  electronics_security_tech: { stat: "tech", category: "technique", difficult: true },
  first_aid: { stat: "tech", category: "technique", basic: true },
  forgery: { stat: "tech", category: "technique" },
  land_vehicle_tech: { stat: "tech", category: "technique" },
  paint_draw_sculpt: { stat: "tech", category: "technique" },
  paramedic: { stat: "tech", category: "technique", difficult: true },
  photography_film: { stat: "tech", category: "technique" },
  pick_lock: { stat: "tech", category: "technique" },
  pick_pocket: { stat: "tech", category: "technique" },
  sea_vehicle_tech: { stat: "tech", category: "technique" },
  weaponstech: { stat: "tech", category: "technique" },
} as const satisfies Record<string, SkillRule>;

export type Skill = keyof typeof SKILL_RULES;
export const SKILLS = Object.keys(SKILL_RULES) as Skill[];

/** Règle d'une compétence, avec ses champs optionnels lisibles. */
export function skillRule(skill: Skill): SkillRule {
  return SKILL_RULES[skill];
}

/** Compétences à un seul exemplaire (sans précision). */
export const SIMPLE_SKILLS = SKILLS.filter((skill) => !skillRule(skill).specialized);
/** Compétences à précision : langue, guide local, science… */
export const SPECIALIZED_SKILLS = SKILLS.filter((skill) => skillRule(skill).specialized);

/** Les dix rôles et l'identifiant de leur capacité de rôle. */
export const ROLES = {
  rockerboy: "charismatic_impact",
  solo: "combat_awareness",
  netrunner: "interface",
  tech: "maker",
  medtech: "medicine",
  media: "credibility",
  exec: "teamwork",
  lawman: "backup",
  fixer: "operator",
  nomad: "moto",
} as const;
export type Role = keyof typeof ROLES;
export const ROLE_IDS = Object.keys(ROLES) as Role[];

/** Création « Formule complète » : points de CARAC et de compétences à répartir. */
export const CREATION = {
  statPoints: 62,
  statMin: 2,
  statMax: 8,
  skillPoints: 86,
  /** Niveau maximum d'une compétence à la création. */
  skillMax: 6,
  /** Niveau minimum des compétences de base. */
  basicSkillMin: 2,
  /** Rang du rôle de départ. */
  roleRank: 4,
  /** Niveau gratuit de la langue d'origine, hors des 86 points. */
  originLanguage: 4,
} as const;

/** Niveau maximum d'une compétence, et rang maximum d'un rôle. */
export const MAX_LEVEL = 10;

/** Coût en PAM pour passer une compétence au niveau `level`. */
export function skillIpCost(skill: Skill, level: number): number {
  return 20 * level * (skillRule(skill).difficult ? 2 : 1);
}

/** Coût en PAM pour passer une capacité de rôle au rang `rank`. */
export function roleIpCost(rank: number): number {
  return 60 * rank;
}

/** Coût en points de création d'un niveau de compétence. */
export function skillPointCost(skill: Skill): number {
  return skillRule(skill).difficult ? 2 : 1;
}

/** Points de santé maximum : 10 + 5 × (COR + VOL) / 2, arrondi au supérieur. */
export function hitPoints(body: number, will: number): number {
  return 10 + 5 * Math.ceil((body + will) / 2);
}

/** Catégories de cyberimplants. */
export const CYBERWARE_CATEGORIES = [
  "fashionware",
  "neuralware",
  "cyberoptics",
  "cyberaudio",
  "internal",
  "external",
  "cyberlimbs",
  "borgware",
] as const;
export type CyberwareCategory = (typeof CYBERWARE_CATEGORIES)[number];

/** Nombre maximum d'implants dans les catégories sans implant de base. */
export const CYBERWARE_CATEGORY_LIMIT = 7;
/** Catégories soumises à cette limite. */
export const LIMITED_CATEGORIES: readonly CyberwareCategory[] = [
  "fashionware",
  "internal",
  "external",
];

/**
 * Réduction de l'Humanité maximum par implant posé : 2, ou 4 pour un
 * cyborgimplant. Un implant qui n'a coûté aucune Humanité ne la réduit pas.
 */
export function humanityMaxPenalty(category: CyberwareCategory): number {
  return category === "borgware" ? 4 : 2;
}
