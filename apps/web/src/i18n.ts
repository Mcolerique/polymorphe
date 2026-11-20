/**
 * Libellés français de l'interface et traduction des identifiants du moteur.
 *
 * Le moteur et le contenu ne manipulent que des identifiants stables
 * (`skill:stealth`, `ability:dex`). C'est ici qu'ils deviennent du texte.
 */
import type { LocalizedText } from "@polymorphe/core";
import type { Ability, ProficiencyLevel, Skill } from "@polymorphe/dnd5e";

/** Texte localisé en français, avec repli sur l'anglais. */
export function localize(text: LocalizedText | undefined): string {
  return text?.fr ?? text?.en ?? "";
}

/** Un nombre avec son signe : `+2`, `+0`, `−1`. */
export function signed(value: number): string {
  return value < 0 ? `−${Math.abs(value)}` : `+${value}`;
}

/** Convertit des pieds en mètres, à la manière des livres français (30 pieds = 9 m). */
export function feetToMeters(feet: number): number {
  return Math.round(feet * 0.3 * 10) / 10;
}

export const ABILITY_NAMES: Record<Ability, string> = {
  str: "Force",
  dex: "Dextérité",
  con: "Constitution",
  int: "Intelligence",
  wis: "Sagesse",
  cha: "Charisme",
};

export const SKILL_NAMES: Record<Skill, string> = {
  acrobatics: "Acrobaties",
  "animal-handling": "Dressage",
  arcana: "Arcanes",
  athletics: "Athlétisme",
  deception: "Tromperie",
  history: "Histoire",
  insight: "Intuition",
  intimidation: "Intimidation",
  investigation: "Investigation",
  medicine: "Médecine",
  nature: "Nature",
  perception: "Perception",
  performance: "Représentation",
  persuasion: "Persuasion",
  religion: "Religion",
  "sleight-of-hand": "Escamotage",
  stealth: "Discrétion",
  survival: "Survie",
};

export const PROFICIENCY_NAMES: Record<ProficiencyLevel, string> = {
  none: "Sans maîtrise",
  half: "Demi-maîtrise",
  full: "Maîtrise",
  expertise: "Expertise",
};

export const RECHARGE_NAMES: Record<string, string> = {
  short_rest: "repos court",
  long_rest: "repos long",
  dawn: "à l'aube",
  never: "ne se recharge pas",
};

export const DAMAGE_TYPES: Record<string, string> = {
  slashing: "tranchant",
  piercing: "perforant",
  bludgeoning: "contondant",
  fire: "feu",
  cold: "froid",
  acid: "acide",
  poison: "poison",
  lightning: "foudre",
  thunder: "tonnerre",
  necrotic: "nécrotique",
  radiant: "radiant",
  psychic: "psychique",
  force: "force",
};

export const WEAPON_PROPERTIES: Record<string, string> = {
  finesse: "finesse",
  reach: "allonge",
  light: "légère",
  heavy: "lourde",
  thrown: "lancer",
  versatile: "polyvalente",
  "two-handed": "à deux mains",
  ammunition: "munitions",
  loading: "chargement",
  special: "spéciale",
  monk: "moine",
};

/** Catégories d'armes et d'armures, et sens, cités par les maîtrises et les octrois. */
export const CATEGORY_NAMES: Record<string, string> = {
  light: "Armures légères",
  medium: "Armures intermédiaires",
  heavy: "Armures lourdes",
  shield: "Boucliers",
  simple: "Armes courantes",
  martial: "Armes de guerre",
  "darkvision-60": "Vision dans le noir (18 m)",
};

/** Catégories dans lesquelles l'équipement de départ laisse choisir un objet. */
export const EQUIPMENT_CATEGORY_NAMES: Record<string, string> = {
  "simple-weapon": "arme courante",
  "martial-weapon": "arme de guerre",
  "simple-melee-weapon": "arme courante de corps à corps",
  "martial-melee-weapon": "arme de guerre de corps à corps",
  "arcane-focus": "focaliseur arcanique",
  "druidic-focus": "focaliseur druidique",
  "holy-symbol": "symbole sacré",
  "musical-instrument": "instrument de musique",
};

export const GRANT_KINDS: Record<string, string> = {
  language: "Langues",
  resistance: "Résistances",
  immunity: "Immunités",
  sense: "Sens",
};

export const LANGUAGE_NAMES: Record<string, string> = {
  common: "Commun",
  dwarvish: "Nain",
  elvish: "Elfique",
  giant: "Géant",
  gnomish: "Gnome",
  goblin: "Gobelin",
  halfling: "Halfelin",
  orc: "Orc",
  abyssal: "Abyssal",
  celestial: "Céleste",
  draconic: "Draconique",
  "deep-speech": "Profond",
  infernal: "Infernal",
  primordial: "Primordial",
  sylvan: "Sylvestre",
  undercommon: "Commun des profondeurs",
};

/** Noms des ressources du SRD, à défaut d'un nom porté par le contenu. */
export const RESOURCE_NAMES: Record<string, string> = {
  rage: "Rage",
  "bardic-inspiration": "Inspiration bardique",
  "channel-divinity": "Conduit divin",
  "wild-shape": "Forme sauvage",
  "second-wind": "Second souffle",
  "action-surge": "Fougue",
  indomitable: "Indomptable",
  ki: "Ki",
  "divine-sense": "Sens divin",
  "lay-on-hands": "Imposition des mains",
  "sorcery-points": "Points de sorcellerie",
  "arcane-recovery": "Restauration arcanique",
  "breath-weapon": "Souffle",
  "relentless-endurance": "Endurance implacable",
};

/** Met en forme un identifiant sans traduction : `thieves-tools` devient « Thieves tools ». */
export function humanize(slug: string): string {
  const words = slug.replaceAll("-", " ");
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** Libellé d'une option de choix : compétence, caractéristique, ou identifiant mis en forme. */
export function optionLabel(option: string): string {
  const [family, name] = option.includes(":") ? option.split(":") : [undefined, option];
  if (name === undefined) return option;
  if (family === "skill" || family === undefined) {
    if (name in SKILL_NAMES) return SKILL_NAMES[name as Skill];
  }
  if (name in ABILITY_NAMES) return ABILITY_NAMES[name as Ability];
  if (name in LANGUAGE_NAMES) return LANGUAGE_NAMES[name] ?? name;
  return humanize(name);
}
