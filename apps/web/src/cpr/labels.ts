/**
 * Libellés français de Cyberpunk RED : CARAC, compétences, rôles, catégories.
 * Le moteur ne manipule que des identifiants ; tout ce qui s'affiche est ici.
 */
import type {
  CprContentEntry,
  CyberwareCategory,
  Role,
  Skill,
  SkillCategory,
  Stat,
} from "@polymorphe/cpr";
import { localize } from "../i18n.ts";
import { t } from "../translate.ts";

/** Abréviation et nom complet de chaque CARAC. */
export const STAT_NAMES: Record<Stat, { short: string; long: string }> = {
  int: { short: "INT", long: t("Intelligence") },
  ref: { short: t("RÉF"), long: t("Réflexes") },
  dex: { short: "DEX", long: t("Dextérité") },
  tech: { short: "TECH", long: t("Technique") },
  cool: { short: t("PRES"), long: t("Prestance") },
  will: { short: t("VOL"), long: t("Volonté") },
  luck: { short: t("CHA"), long: t("Chance") },
  move: { short: t("MOUV"), long: t("Mouvement") },
  body: { short: t("COR"), long: t("Corps") },
  emp: { short: "EMP", long: t("Empathie") },
};

export const SKILL_CATEGORY_NAMES: Record<SkillCategory, string> = {
  awareness: t("Vigilance"),
  body: t("Corps"),
  control: t("Contrôle"),
  education: t("Éducation"),
  fighting: t("Combat"),
  performance: t("Représentation"),
  ranged: t("Tir"),
  social: t("Sociabilité"),
  technique: t("Technique"),
};

export const SKILL_NAMES: Record<Skill, string> = {
  concentration: t("Concentration"),
  conceal_reveal_object: t("Dissimulation/Révélation d'objet"),
  lip_reading: t("Lecture sur les lèvres"),
  perception: t("Perception"),
  tracking: t("Pistage"),
  athletics: t("Athlétisme"),
  contortionist: t("Contorsion"),
  dance: t("Danse"),
  endurance: t("Endurance"),
  resist_torture_drugs: t("Résistance à la torture/aux drogues"),
  stealth: t("Discrétion"),
  drive_land_vehicle: t("Conduite de véhicule terrestre"),
  pilot_air_vehicle: t("Pilotage de véhicule aérien"),
  pilot_sea_vehicle: t("Pilotage de véhicule maritime"),
  riding: t("Équitation"),
  accounting: t("Comptabilité"),
  animal_handling: t("Dressage"),
  bureaucracy: t("Bureaucratie"),
  business: t("Gestion d'affaires"),
  composition: t("Composition"),
  criminology: t("Criminologie"),
  cryptography: t("Cryptographie"),
  deduction: t("Déduction"),
  education: t("Connaissance"),
  gamble: t("Jeux de hasard"),
  language: t("Langue"),
  library_search: t("Bibliothèque"),
  local_expert: t("Guide local"),
  science: t("Science"),
  tactics: t("Tactique"),
  wilderness_survival: t("Survie en milieu hostile"),
  brawling: t("Bagarre"),
  evasion: t("Esquive"),
  martial_arts: t("Art martial"),
  melee_weapon: t("Arme de mêlée"),
  acting: t("Jeu d'acteur"),
  play_instrument: t("Instrument"),
  archery: t("Tir à l'arc"),
  autofire: t("Tir automatique"),
  handgun: t("Pistolet"),
  heavy_weapons: t("Armes lourdes"),
  shoulder_arms: t("Armes d'épaule"),
  bribery: t("Corruption"),
  conversation: t("Conversation"),
  human_perception: t("Psychologie"),
  interrogation: t("Interrogatoire"),
  persuasion: t("Persuasion"),
  personal_grooming: t("Look"),
  streetwise: t("Connaissance de la rue"),
  trading: t("Négoce"),
  wardrobe_style: t("Habillement et style"),
  air_vehicle_tech: t("Aérotech"),
  basic_tech: t("Électronique"),
  cybertech: t("Cybertech"),
  demolitions: t("Explosifs"),
  electronics_security_tech: t("Sécurité électronique"),
  first_aid: t("Premiers secours"),
  forgery: t("Contrefaçon"),
  land_vehicle_tech: t("Terratech"),
  paint_draw_sculpt: t("Arts plastiques"),
  paramedic: t("Assistance médicale"),
  photography_film: t("Photos et films"),
  pick_lock: t("Crochetage"),
  pick_pocket: t("Pickpocket"),
  sea_vehicle_tech: t("Maritech"),
  weaponstech: t("Armurerie"),
};

/** Ce que précise une compétence à précision, pour le champ de saisie. */
export const SPECIALTY_HINTS: Partial<Record<Skill, string>> = {
  language: "langue",
  local_expert: t("quartier ou lieu"),
  science: "discipline",
  martial_arts: "discipline",
  play_instrument: "instrument",
};

export const ROLE_NAMES: Record<Role, string> = {
  rockerboy: t("Rockeur"),
  solo: t("Solo"),
  netrunner: t("Netrunner"),
  tech: t("Techie"),
  medtech: t("Medtech"),
  media: t("Média"),
  exec: t("Corporatiste"),
  lawman: t("Justicier"),
  fixer: t("Fixer"),
  nomad: t("Nomade"),
};

/** Capacité de rôle, par identifiant de capacité. */
export const ROLE_ABILITY_NAMES: Record<string, string> = {
  charismatic_impact: t("Charisme irrésistible"),
  combat_awareness: t("Conscience tactique"),
  interface: t("Interface"),
  maker: t("Bricoleur"),
  medicine: t("Médecine"),
  credibility: t("Crédibilité"),
  teamwork: t("Travail d'équipe"),
  backup: t("Renforts"),
  operator: t("Intermédiaire"),
  moto: t("Moto"),
};

export const CYBERWARE_CATEGORY_NAMES: Record<CyberwareCategory | "unknown", string> = {
  fashionware: t("Cyberfashion"),
  neuralware: t("Neuromatériel"),
  cyberoptics: t("Cyberoptiques"),
  cyberaudio: t("Cyberaudio"),
  internal: t("Corporels internes"),
  external: t("Corporels externes"),
  cyberlimbs: t("Cybermembres"),
  borgware: t("Cyborgimplants"),
  unknown: t("Inconnu"),
};

export const INSTALL_NAMES = {
  mall: t("Boutique"),
  clinic: t("Centre médical"),
  hospital: t("Hôpital"),
};

export const ARMOR_LOCATIONS = { head: t("Tête"), body: t("Corps"), shield: t("Bouclier") };

/** Retrouve une entrée par identifiant, à sa révision courante. */
export type Find = (id: string) => CprContentEntry | undefined;

/** Libellé d'une source de contribution dans le détail d'un calcul. */
export function sourceLabel(find: Find, source: string): string {
  if (source === "base") return t("Valeur de base");
  if (source === "level") return t("Niveau");
  if (source === "armor-penalty") return t("Malus d'armure");
  if (source === "humanity") return t("Perte d'Humanité");
  if (source === "humanity-change") return t("Événements et thérapies");
  if (source === "humanity-cap") return t("Plafond (Humanité maximum)");
  if (source === "death-save-penalty") return t("Malus de sauvegarde");
  if (source.startsWith("custom:")) return source.slice("custom:".length);
  const [kind, id] = source.split(":") as [string, string | undefined];
  if (kind === "stat" && id && id in STAT_NAMES) return STAT_NAMES[id as Stat].long;
  if (kind === "skill" && id && id in SKILL_NAMES) return SKILL_NAMES[id as Skill];
  const entry = find(source);
  return entry ? localize(entry.name) : source;
}

/** Nom affiché d'une ligne de compétence : « Langue (japonais) ». */
export function skillLabel(skill: Skill, specialty?: { name: string }): string {
  const name = SKILL_NAMES[skill];
  if (!specialty) return name;
  return `${name} (${specialty.name || SPECIALTY_HINTS[skill] || t("à préciser")})`;
}
