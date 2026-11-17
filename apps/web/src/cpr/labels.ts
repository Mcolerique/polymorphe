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

/** Abréviation et nom complet de chaque CARAC. */
export const STAT_NAMES: Record<Stat, { short: string; long: string }> = {
  int: { short: "INT", long: "Intelligence" },
  ref: { short: "RÉF", long: "Réflexes" },
  dex: { short: "DEX", long: "Dextérité" },
  tech: { short: "TECH", long: "Technique" },
  cool: { short: "PRES", long: "Prestance" },
  will: { short: "VOL", long: "Volonté" },
  luck: { short: "CHA", long: "Chance" },
  move: { short: "MOUV", long: "Mouvement" },
  body: { short: "COR", long: "Corps" },
  emp: { short: "EMP", long: "Empathie" },
};

export const SKILL_CATEGORY_NAMES: Record<SkillCategory, string> = {
  awareness: "Vigilance",
  body: "Corps",
  control: "Contrôle",
  education: "Éducation",
  fighting: "Combat",
  performance: "Représentation",
  ranged: "Tir",
  social: "Sociabilité",
  technique: "Technique",
};

export const SKILL_NAMES: Record<Skill, string> = {
  concentration: "Concentration",
  conceal_reveal_object: "Dissimulation/Révélation d'objet",
  lip_reading: "Lecture sur les lèvres",
  perception: "Perception",
  tracking: "Pistage",
  athletics: "Athlétisme",
  contortionist: "Contorsion",
  dance: "Danse",
  endurance: "Endurance",
  resist_torture_drugs: "Résistance à la torture/aux drogues",
  stealth: "Discrétion",
  drive_land_vehicle: "Conduite de véhicule terrestre",
  pilot_air_vehicle: "Pilotage de véhicule aérien",
  pilot_sea_vehicle: "Pilotage de véhicule maritime",
  riding: "Équitation",
  accounting: "Comptabilité",
  animal_handling: "Dressage",
  bureaucracy: "Bureaucratie",
  business: "Gestion d'affaires",
  composition: "Composition",
  criminology: "Criminologie",
  cryptography: "Cryptographie",
  deduction: "Déduction",
  education: "Connaissance",
  gamble: "Jeux de hasard",
  language: "Langue",
  library_search: "Bibliothèque",
  local_expert: "Guide local",
  science: "Science",
  tactics: "Tactique",
  wilderness_survival: "Survie en milieu hostile",
  brawling: "Bagarre",
  evasion: "Esquive",
  martial_arts: "Art martial",
  melee_weapon: "Arme de mêlée",
  acting: "Jeu d'acteur",
  play_instrument: "Instrument",
  archery: "Tir à l'arc",
  autofire: "Tir automatique",
  handgun: "Pistolet",
  heavy_weapons: "Armes lourdes",
  shoulder_arms: "Armes d'épaule",
  bribery: "Corruption",
  conversation: "Conversation",
  human_perception: "Psychologie",
  interrogation: "Interrogatoire",
  persuasion: "Persuasion",
  personal_grooming: "Look",
  streetwise: "Connaissance de la rue",
  trading: "Négoce",
  wardrobe_style: "Habillement et style",
  air_vehicle_tech: "Aérotech",
  basic_tech: "Électronique",
  cybertech: "Cybertech",
  demolitions: "Explosifs",
  electronics_security_tech: "Sécurité électronique",
  first_aid: "Premiers secours",
  forgery: "Contrefaçon",
  land_vehicle_tech: "Terratech",
  paint_draw_sculpt: "Arts plastiques",
  paramedic: "Assistance médicale",
  photography_film: "Photos et films",
  pick_lock: "Crochetage",
  pick_pocket: "Pickpocket",
  sea_vehicle_tech: "Maritech",
  weaponstech: "Armurerie",
};

/** Ce que précise une compétence à précision, pour le champ de saisie. */
export const SPECIALTY_HINTS: Partial<Record<Skill, string>> = {
  language: "langue",
  local_expert: "quartier ou lieu",
  science: "discipline",
  martial_arts: "discipline",
  play_instrument: "instrument",
};

export const ROLE_NAMES: Record<Role, string> = {
  rockerboy: "Rockeur",
  solo: "Solo",
  netrunner: "Netrunner",
  tech: "Techie",
  medtech: "Medtech",
  media: "Média",
  exec: "Corporatiste",
  lawman: "Justicier",
  fixer: "Fixer",
  nomad: "Nomade",
};

/** Capacité de rôle, par identifiant de capacité. */
export const ROLE_ABILITY_NAMES: Record<string, string> = {
  charismatic_impact: "Charisme irrésistible",
  combat_awareness: "Conscience tactique",
  interface: "Interface",
  maker: "Bricoleur",
  medicine: "Médecine",
  credibility: "Crédibilité",
  teamwork: "Travail d'équipe",
  backup: "Renforts",
  operator: "Intermédiaire",
  moto: "Moto",
};

export const CYBERWARE_CATEGORY_NAMES: Record<CyberwareCategory | "unknown", string> = {
  fashionware: "Cyberfashion",
  neuralware: "Neuromatériel",
  cyberoptics: "Cyberoptiques",
  cyberaudio: "Cyberaudio",
  internal: "Corporels internes",
  external: "Corporels externes",
  cyberlimbs: "Cybermembres",
  borgware: "Cyborgimplants",
  unknown: "Inconnu",
};

export const INSTALL_NAMES = { mall: "Boutique", clinic: "Centre médical", hospital: "Hôpital" };

export const ARMOR_LOCATIONS = { head: "Tête", body: "Corps", shield: "Bouclier" };

/** Retrouve une entrée par identifiant, à sa révision courante. */
export type Find = (id: string) => CprContentEntry | undefined;

/** Libellé d'une source de contribution dans le détail d'un calcul. */
export function sourceLabel(find: Find, source: string): string {
  if (source === "base") return "Valeur de base";
  if (source === "level") return "Niveau";
  if (source === "armor-penalty") return "Malus d'armure";
  if (source === "humanity") return "Perte d'Humanité";
  if (source === "humanity-change") return "Événements et thérapies";
  if (source === "humanity-cap") return "Plafond (Humanité maximum)";
  if (source === "death-save-penalty") return "Malus de sauvegarde";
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
  return `${name} (${specialty.name || SPECIALTY_HINTS[skill] || "à préciser"})`;
}
