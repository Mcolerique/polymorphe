/**
 * Règles de base d'Avatar Legends : caractéristiques, manœuvres de base,
 * états, statuts, approches de combat et barèmes. Uniquement des données
 * mécaniques ; les libellés affichés sont traduits par l'interface.
 */

/** Les quatre caractéristiques : Créativité, Concentration, Harmonie, Enthousiasme. */
export const STATS = ["creativity", "focus", "harmony", "passion"] as const;
export type Stat = (typeof STATS)[number];

/** Bornes d'une caractéristique. */
export const STAT_MIN = -1;
/** Maximum par les évolutions (« +1 à une caractéristique ») et à la création. */
export const STAT_MAX_ADVANCEMENT = 2;
/** Maximum absolu, atteint seulement grâce à certaines manœuvres. */
export const STAT_MAX = 3;

/**
 * Les manœuvres de base et la caractéristique utilisée. Les manœuvres
 * d'équilibre (rappeler à l'ordre, refuser un rappel à l'ordre, résister à un
 * changement d'équilibre, être à la hauteur de son principe) se jouent avec un
 * principe, pas avec une caractéristique.
 */
export const BASIC_MOVES = {
  assess_situation: "creativity",
  guide_comfort: "harmony",
  intimidate: "passion",
  plead: "harmony",
  push_luck: "passion",
  rely_skills: "focus",
  trick: "creativity",
  call_out: null,
  deny_callout: null,
  resist_shift: null,
  live_up: null,
} as const satisfies Record<string, Stat | null>;
export type BasicMove = keyof typeof BASIC_MOVES;
export const BASIC_MOVE_IDS = Object.keys(BASIC_MOVES) as BasicMove[];

/** Les cinq états et les manœuvres qu'ils pénalisent de −2. */
export const CONDITIONS = {
  troubled: ["plead", "rely_skills"],
  guilty: ["push_luck", "deny_callout"],
  angry: ["guide_comfort", "assess_situation"],
  insecure: ["trick", "resist_shift"],
  afraid: ["intimidate", "call_out"],
} as const satisfies Record<string, readonly BasicMove[]>;
export type Condition = keyof typeof CONDITIONS;
export const CONDITION_IDS = Object.keys(CONDITIONS) as Condition[];

/** Malus d'un état aux manœuvres qu'il touche. */
export const CONDITION_PENALTY = -2;

/** Statuts de combat, positifs puis négatifs. */
export const POSITIVE_STATUSES = ["empowered", "favored", "inspired", "prepared"] as const;
export const NEGATIVE_STATUSES = ["doomed", "impaired", "trapped", "stunned"] as const;
export const STATUSES = [...POSITIVE_STATUSES, ...NEGATIVE_STATUSES] as const;
export type Status = (typeof STATUSES)[number];

/**
 * Les trois approches d'une passe d'armes et la caractéristique du test de
 * posture : défendre et prendre à revers (Concentration), avancer et attaquer
 * (Enthousiasme), esquiver et analyser (Créativité ou Harmonie, au choix).
 */
export const APPROACHES = {
  defend_maneuver: ["focus"],
  advance_attack: ["passion"],
  evade_observe: ["creativity", "harmony"],
} as const satisfies Record<string, readonly Stat[]>;
export type Approach = keyof typeof APPROACHES;
export const APPROACH_IDS = Object.keys(APPROACHES) as Approach[];

/** Maîtrise d'une technique : acquise, pratiquée, maîtrisée. */
export const MASTERY_LEVELS = ["learned", "practiced", "mastered"] as const;
export type Mastery = (typeof MASTERY_LEVELS)[number];

/** Entraînements : les quatre maîtrises, les armes et la technologie. */
export const TRAININGS = ["water", "earth", "fire", "air", "weapons", "technology"] as const;
export type Training = (typeof TRAININGS)[number];

/** Origines proposées par les livrets. */
export const BACKGROUNDS = [
  "military",
  "monastic",
  "outlaw",
  "privileged",
  "urban",
  "wilderness",
] as const;
export type Background = (typeof BACKGROUNDS)[number];

/** Nombre de cases de fatigue. */
export const FATIGUE_MAX = 5;

/** L'équilibre va de −3 (second principe) à +3 (premier principe). */
export const BALANCE_LIMIT = 3;

/** Cases de progression à cocher avant une évolution. */
export const GROWTH_PER_ADVANCEMENT = 4;

/** Création : manœuvres à choisir dans son livret, et +1 à une caractéristique. */
export const CREATION = { moves: 2, statBoost: 1 } as const;

/** Les évolutions possibles. */
export const ADVANCEMENTS = [
  "playbook_move", // une nouvelle manœuvre de son livret
  "other_move", // une manœuvre d'un autre livret
  "stat", // +1 à une caractéristique (maximum +2)
  "shift_center", // décaler son centre d'une case
  "moment", // débloquer son moment d'équilibre
] as const;
export type Advancement = (typeof ADVANCEMENTS)[number];

/**
 * Nombre de fois qu'une évolution peut être prise : deux manœuvres de son
 * livret, deux d'autres livrets, et le moment d'équilibre une seconde fois
 * après l'avoir utilisé. Les autres n'ont pas de limite de cases (la
 * caractéristique est plafonnée à +2 par les évolutions).
 */
export const ADVANCEMENT_LIMITS: Partial<Record<Advancement, number>> = {
  playbook_move: 2,
  other_move: 2,
  moment: 2,
};
