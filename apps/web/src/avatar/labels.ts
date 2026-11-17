/**
 * Libellés français d'Avatar Legends, tels que les emploie le livre de base.
 * Le moteur ne manipule que des identifiants ; tout ce qui s'affiche est ici.
 */
import type {
  Advancement,
  Approach,
  AvatarContentEntry,
  Background,
  BasicMove,
  Condition,
  Mastery,
  Stat,
  Status,
  Training,
} from "@polymorphe/avatar";
import { localize } from "../i18n.ts";

export const STAT_NAMES: Record<Stat, string> = {
  creativity: "Créativité",
  focus: "Concentration",
  harmony: "Harmonie",
  passion: "Enthousiasme",
};

export const BASIC_MOVE_NAMES: Record<BasicMove, string> = {
  assess_situation: "Évaluer la situation",
  guide_comfort: "Conseiller et réconforter",
  intimidate: "Intimider",
  plead: "Supplier",
  push_luck: "Jouer avec le feu",
  rely_skills: "Compter sur ses capacités et son entraînement",
  trick: "Duper",
  call_out: "Rappeler quelqu'un à l'ordre",
  deny_callout: "Refuser un rappel à l'ordre",
  resist_shift: "Résister à un changement d'équilibre",
  live_up: "Agir en respectant son principe",
};

export const CONDITION_NAMES: Record<Condition, string> = {
  troubled: "Confus",
  guilty: "Coupable",
  angry: "En colère",
  insecure: "Fragile",
  afraid: "Terrifié",
};

/**
 * Comment effacer chaque état, résumé en quelques mots (le texte exact est
 * sur les livrets).
 */
export const CONDITION_CLEARING: Record<Condition, string> = {
  troubled: "chercher conseil auprès d'un mentor ou d'une figure importante",
  guilty: "renoncer à quelque chose de personnel pour se pardonner",
  angry: "briser quelque chose d'important ou s'en prendre à un ami",
  insecure: "agir imprudemment sans prévenir ses compagnons",
  afraid: "fuir le danger ou la difficulté",
};

export const STATUS_NAMES: Record<Status, string> = {
  empowered: "Renforcé",
  favored: "Avantagé",
  inspired: "Confiant",
  prepared: "Prêt",
  doomed: "En danger",
  impaired: "Gêné",
  trapped: "Piégé",
  stunned: "Étourdi",
};

export const APPROACH_NAMES: Record<Approach, string> = {
  defend_maneuver: "Défendre et prendre à revers",
  advance_attack: "Avancer et attaquer",
  evade_observe: "Esquiver et analyser",
};

export const MASTERY_NAMES: Record<Mastery, string> = {
  learned: "Acquise",
  practiced: "Pratiquée",
  mastered: "Maîtrisée",
};

export const TRAINING_NAMES: Record<Training | "universal" | "group", string> = {
  water: "Maîtrise de l'Eau",
  earth: "Maîtrise de la Terre",
  fire: "Maîtrise du Feu",
  air: "Maîtrise de l'Air",
  weapons: "Armes",
  technology: "Technologie",
  universal: "Universelle",
  group: "De groupe",
};

export const BACKGROUND_NAMES: Record<Background, string> = {
  military: "Militaire",
  monastic: "Ordre monacal",
  outlaw: "Hors-la-loi",
  privileged: "Privilégié",
  urban: "Citadin",
  wilderness: "Campagnard",
};

export const ADVANCEMENT_NAMES: Record<Advancement, string> = {
  playbook_move: "Nouvelle manœuvre de votre livret",
  other_move: "Nouvelle manœuvre d'un autre livret",
  stat: "+1 à une caractéristique (maximum +2)",
  shift_center: "Décaler votre centre d'une case",
  moment: "Débloquer votre moment d'équilibre",
};

/**
 * Les trois questions de progression communes, résumées (le texte exact est
 * dans le livre de base) ; chaque livret en ajoute une.
 */
export const GROWTH_QUESTIONS = [
  "Avez-vous découvert quelque chose d'important sur le monde ?",
  "Avez-vous neutralisé une menace ou réglé le problème d'une communauté ?",
  "Avez-vous aidé quelqu'un à trouver l'équilibre, ou fini la séance centré ?",
];

/** Retrouve une entrée par identifiant, à sa révision courante. */
export type Find = (id: string) => AvatarContentEntry | undefined;

/** Libellé d'une source de contribution dans le détail d'un calcul. */
export function sourceLabel(find: Find, source: string): string {
  if (source === "base") return "Sans livret";
  if (source === "stat-boost") return "+1 de création";
  if (source === "advancement") return "Évolutions";
  const [kind, id] = source.split(":") as [string, string | undefined];
  if (kind === "stat" && id && id in STAT_NAMES) return STAT_NAMES[id as Stat];
  if (kind === "condition" && id && id in CONDITION_NAMES) {
    return `État ${CONDITION_NAMES[id as Condition]}`;
  }
  // Une manœuvre : `playbook:…#identifiant`.
  const [entryId, moveId] = source.split("#");
  const entry = find(entryId ?? source);
  if (entry?.type === "playbook" && moveId) {
    const move = entry.data.moves.find((candidate) => candidate.id === moveId);
    if (move) return localize(move.name);
  }
  return entry ? localize(entry.name) : source;
}
