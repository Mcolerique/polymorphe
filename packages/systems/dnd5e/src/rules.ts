/**
 * Constantes et tables des règles de base de D&D 5e (2014).
 * Tout vient du SRD 5.1.
 */

/** Les six caractéristiques. */
export const ABILITIES = ["str", "dex", "con", "int", "wis", "cha"] as const;
export type Ability = (typeof ABILITIES)[number];

/** Les compétences et la caractéristique dont chacune dépend. */
export const SKILL_ABILITIES = {
  acrobatics: "dex",
  "animal-handling": "wis",
  arcana: "int",
  athletics: "str",
  deception: "cha",
  history: "int",
  insight: "wis",
  intimidation: "cha",
  investigation: "int",
  medicine: "wis",
  nature: "int",
  perception: "wis",
  performance: "cha",
  persuasion: "cha",
  religion: "int",
  "sleight-of-hand": "dex",
  stealth: "dex",
  survival: "wis",
} as const satisfies Record<string, Ability>;
export type Skill = keyof typeof SKILL_ABILITIES;
export const SKILLS = Object.keys(SKILL_ABILITIES) as Skill[];

/** Niveaux de maîtrise, du plus faible au plus fort. */
export const PROFICIENCY_LEVELS = ["none", "half", "full", "expertise"] as const;
export type ProficiencyLevel = (typeof PROFICIENCY_LEVELS)[number];

/** Modificateur d'une caractéristique : 10 donne +0, 14 donne +2, 8 donne -1. */
export function abilityModifier(score: number): number {
  return Math.floor((score - 10) / 2);
}

/** Bonus de maîtrise selon le niveau total du personnage : +2 au niveau 1, +6 au 17. */
export function proficiencyBonus(level: number): number {
  return 2 + Math.floor((Math.max(level, 1) - 1) / 4);
}

/** Part du bonus de maîtrise apportée par un niveau de maîtrise. */
export function proficiencyValue(level: ProficiencyLevel, bonus: number): number {
  switch (level) {
    case "none":
      return 0;
    case "half":
      return Math.floor(bonus / 2);
    case "full":
      return bonus;
    case "expertise":
      return bonus * 2;
  }
}

/** Garde le plus fort de deux niveaux de maîtrise. */
export function bestProficiency(a: ProficiencyLevel, b: ProficiencyLevel): ProficiencyLevel {
  return PROFICIENCY_LEVELS.indexOf(a) >= PROFICIENCY_LEVELS.indexOf(b) ? a : b;
}

/**
 * Emplacements de sorts par niveau de lanceur (table du multiclassage).
 * `SPELL_SLOTS[n - 1]` liste le nombre d'emplacements de niveau 1, 2, 3…
 */
export const SPELL_SLOTS: readonly (readonly number[])[] = [
  [2],
  [3],
  [4, 2],
  [4, 3],
  [4, 3, 2],
  [4, 3, 3],
  [4, 3, 3, 1],
  [4, 3, 3, 2],
  [4, 3, 3, 3, 1],
  [4, 3, 3, 3, 2],
  [4, 3, 3, 3, 2, 1],
  [4, 3, 3, 3, 2, 1],
  [4, 3, 3, 3, 2, 1, 1],
  [4, 3, 3, 3, 2, 1, 1],
  [4, 3, 3, 3, 2, 1, 1, 1],
  [4, 3, 3, 3, 2, 1, 1, 1],
  [4, 3, 3, 3, 2, 1, 1, 1, 1],
  [4, 3, 3, 3, 3, 1, 1, 1, 1],
  [4, 3, 3, 3, 3, 2, 1, 1, 1],
  [4, 3, 3, 3, 3, 2, 2, 1, 1],
];

/**
 * Magie de pacte (occultiste) : `[nombre d'emplacements, niveau des emplacements]`
 * pour chaque niveau de classe, de 1 à 20. Ces emplacements sont à part et ne
 * se cumulent pas avec ceux des autres classes.
 */
export const PACT_SLOTS: readonly (readonly [count: number, slotLevel: number])[] = [
  [1, 1],
  [2, 1],
  [2, 2],
  [2, 2],
  [2, 3],
  [2, 3],
  [2, 4],
  [2, 4],
  [2, 5],
  [2, 5],
  [3, 5],
  [3, 5],
  [3, 5],
  [3, 5],
  [3, 5],
  [3, 5],
  [4, 5],
  [4, 5],
  [4, 5],
  [4, 5],
];

/** Vitesse d'incantation d'une classe : détermine son poids dans le niveau de lanceur. */
export const CASTER_PROGRESSIONS = ["full", "half", "third", "pact"] as const;
export type CasterProgression = (typeof CASTER_PROGRESSIONS)[number];
