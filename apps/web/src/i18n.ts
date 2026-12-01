/**
 * Libellés français de l'interface et traduction des identifiants du moteur.
 *
 * Le moteur et le contenu ne manipulent que des identifiants stables
 * (`skill:stealth`, `ability:dex`). C'est ici qu'ils deviennent du texte.
 */
import type { LocalizedText } from "@polymorphe/core";
import type { Ability, ProficiencyLevel, Skill } from "@polymorphe/dnd5e";
import { language, t } from "./translate.ts";

/**
 * Texte de contenu dans la langue de l'interface : le français s'il existe
 * (repli sur l'anglais), ou l'anglais.
 */
export function localize(text: LocalizedText | undefined): string {
  if (language === "en") return text?.en ?? text?.fr ?? "";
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
  str: t("Force"),
  dex: t("Dextérité"),
  con: t("Constitution"),
  int: t("Intelligence"),
  wis: t("Sagesse"),
  cha: t("Charisme"),
};

export const SKILL_NAMES: Record<Skill, string> = {
  acrobatics: t("Acrobaties"),
  "animal-handling": t("Dressage"),
  arcana: t("Arcanes"),
  athletics: t("Athlétisme"),
  deception: t("Tromperie"),
  history: t("Histoire"),
  insight: t("Intuition"),
  intimidation: t("Intimidation"),
  investigation: t("Investigation"),
  medicine: t("Médecine"),
  nature: t("Nature"),
  perception: t("Perception"),
  performance: t("Représentation"),
  persuasion: t("Persuasion"),
  religion: t("Religion"),
  "sleight-of-hand": t("Escamotage"),
  stealth: t("Discrétion"),
  survival: t("Survie"),
};

export const PROFICIENCY_NAMES: Record<ProficiencyLevel, string> = {
  none: t("Sans maîtrise"),
  half: t("Demi-maîtrise"),
  full: t("Maîtrise"),
  expertise: t("Expertise"),
};

export const RECHARGE_NAMES: Record<string, string> = {
  short_rest: t("repos court"),
  long_rest: t("repos long"),
  dawn: t("à l'aube"),
  never: t("ne se recharge pas"),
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
  necrotic: t("nécrotique"),
  radiant: "radiant",
  psychic: "psychique",
  force: "force",
};

export const WEAPON_PROPERTIES: Record<string, string> = {
  finesse: "finesse",
  reach: "allonge",
  light: t("légère"),
  heavy: "lourde",
  thrown: "lancer",
  versatile: "polyvalente",
  "two-handed": t("à deux mains"),
  ammunition: "munitions",
  loading: "chargement",
  special: t("spéciale"),
  monk: "moine",
};

/** Catégories d'armes et d'armures, et sens, cités par les maîtrises et les octrois. */
export const CATEGORY_NAMES: Record<string, string> = {
  light: t("Armures légères"),
  medium: t("Armures intermédiaires"),
  heavy: t("Armures lourdes"),
  shield: t("Boucliers"),
  simple: t("Armes courantes"),
  martial: t("Armes de guerre"),
  "darkvision-60": t("Vision dans le noir (18 m)"),
};

/** Catégories dans lesquelles l'équipement de départ laisse choisir un objet. */
export const EQUIPMENT_CATEGORY_NAMES: Record<string, string> = {
  "simple-weapon": t("arme courante"),
  "martial-weapon": t("arme de guerre"),
  "simple-melee-weapon": t("arme courante de corps à corps"),
  "martial-melee-weapon": t("arme de guerre de corps à corps"),
  "arcane-focus": t("focaliseur arcanique"),
  "druidic-focus": t("focaliseur druidique"),
  "holy-symbol": t("symbole sacré"),
  "musical-instrument": t("instrument de musique"),
};

export const GRANT_KINDS: Record<string, string> = {
  language: t("Langues"),
  resistance: t("Résistances"),
  immunity: t("Immunités"),
  sense: t("Sens"),
};

export const LANGUAGE_NAMES: Record<string, string> = {
  common: t("Commun"),
  dwarvish: t("Nain"),
  elvish: t("Elfique"),
  giant: t("Géant"),
  gnomish: t("Gnome"),
  goblin: t("Gobelin"),
  halfling: t("Halfelin"),
  orc: t("Orc"),
  abyssal: t("Abyssal"),
  celestial: t("Céleste"),
  draconic: t("Draconique"),
  "deep-speech": t("Profond"),
  infernal: t("Infernal"),
  primordial: t("Primordial"),
  sylvan: t("Sylvestre"),
  undercommon: t("Commun des profondeurs"),
};

/** Noms des ressources du SRD, à défaut d'un nom porté par le contenu. */
export const RESOURCE_NAMES: Record<string, string> = {
  rage: t("Rage"),
  "bardic-inspiration": t("Inspiration bardique"),
  "channel-divinity": t("Conduit divin"),
  "wild-shape": t("Forme sauvage"),
  "second-wind": t("Second souffle"),
  "action-surge": t("Fougue"),
  indomitable: t("Indomptable"),
  ki: t("Ki"),
  "divine-sense": t("Sens divin"),
  "lay-on-hands": t("Imposition des mains"),
  "sorcery-points": t("Points de sorcellerie"),
  "arcane-recovery": t("Restauration arcanique"),
  "breath-weapon": t("Souffle"),
  "relentless-endurance": t("Endurance implacable"),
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
