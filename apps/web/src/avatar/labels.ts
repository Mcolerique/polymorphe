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
  NpcRank,
  Stat,
  Status,
  Training,
} from "@polymorphe/avatar";
import { localize } from "../i18n.ts";
import { t, tc } from "../translate.ts";

export const STAT_NAMES: Record<Stat, string> = {
  creativity: t("Créativité"),
  // « Concentration » a un autre sens en D&D : traduction propre à Avatar.
  focus: tc("avatar", "Concentration"),
  harmony: t("Harmonie"),
  passion: t("Enthousiasme"),
};

export const BASIC_MOVE_NAMES: Record<BasicMove, string> = {
  assess_situation: t("Évaluer la situation"),
  guide_comfort: t("Conseiller et réconforter"),
  intimidate: t("Intimider"),
  plead: t("Supplier"),
  push_luck: t("Jouer avec le feu"),
  rely_skills: t("Compter sur ses capacités et son entraînement"),
  trick: t("Duper"),
  call_out: t("Rappeler quelqu'un à l'ordre"),
  deny_callout: t("Refuser un rappel à l'ordre"),
  resist_shift: t("Résister à un changement d'équilibre"),
  live_up: t("Agir en respectant son principe"),
};

export const CONDITION_NAMES: Record<Condition, string> = {
  troubled: t("Confus"),
  guilty: t("Coupable"),
  angry: t("En colère"),
  insecure: t("Fragile"),
  afraid: t("Terrifié"),
};

/**
 * Comment effacer chaque état, résumé en quelques mots (le texte exact est
 * sur les livrets).
 */
export const CONDITION_CLEARING: Record<Condition, string> = {
  troubled: t("chercher conseil auprès d'un mentor ou d'une figure importante"),
  guilty: t("renoncer à quelque chose de personnel pour se pardonner"),
  angry: t("briser quelque chose d'important ou s'en prendre à un ami"),
  insecure: t("agir imprudemment sans prévenir ses compagnons"),
  afraid: t("fuir le danger ou la difficulté"),
};

export const STATUS_NAMES: Record<Status, string> = {
  empowered: t("Renforcé"),
  favored: t("Avantagé"),
  inspired: t("Confiant"),
  prepared: t("Prêt"),
  doomed: t("En danger"),
  impaired: t("Gêné"),
  trapped: t("Piégé"),
  stunned: t("Étourdi"),
};

export const APPROACH_NAMES: Record<Approach, string> = {
  defend_maneuver: t("Défendre et prendre à revers"),
  advance_attack: t("Avancer et attaquer"),
  evade_observe: t("Esquiver et analyser"),
};

/** Rangs des PNJ. */
export const NPC_RANK_NAMES: Record<NpcRank, string> = {
  minor: t("PNJ mineur"),
  major: t("PNJ majeur"),
  master: t("Maître"),
};

export const MASTERY_NAMES: Record<Mastery, string> = {
  learned: t("Acquise"),
  practiced: t("Pratiquée"),
  mastered: t("Maîtrisée"),
};

export const TRAINING_NAMES: Record<Training | "universal" | "group", string> = {
  water: t("Maîtrise de l'Eau"),
  earth: t("Maîtrise de la Terre"),
  fire: t("Maîtrise du Feu"),
  air: t("Maîtrise de l'Air"),
  weapons: t("Armes"),
  technology: t("Technologie"),
  universal: t("Universelle"),
  group: t("De groupe"),
};

export const BACKGROUND_NAMES: Record<Background, string> = {
  military: t("Militaire"),
  monastic: t("Ordre monacal"),
  outlaw: t("Hors-la-loi"),
  privileged: t("Privilégié"),
  urban: t("Citadin"),
  wilderness: t("Campagnard"),
};

export const ADVANCEMENT_NAMES: Record<Advancement, string> = {
  playbook_move: t("Nouvelle manœuvre de votre livret"),
  other_move: t("Nouvelle manœuvre d'un autre livret"),
  stat: "+1 à une caractéristique (maximum +2)",
  shift_center: t("Décaler votre centre d'une case"),
  moment: t("Débloquer votre moment d'équilibre"),
};

/**
 * Les trois questions de progression communes, résumées (le texte exact est
 * dans le livre de base) ; chaque livret en ajoute une.
 */
export const GROWTH_QUESTIONS = [
  t("Avez-vous découvert quelque chose d'important sur le monde ?"),
  t("Avez-vous neutralisé une menace ou réglé le problème d'une communauté ?"),
  t("Avez-vous aidé quelqu'un à trouver l'équilibre, ou fini la séance centré ?"),
];

/** Retrouve une entrée par identifiant, à sa révision courante. */
export type Find = (id: string) => AvatarContentEntry | undefined;

/** Libellé d'une source de contribution dans le détail d'un calcul. */
export function sourceLabel(find: Find, source: string): string {
  if (source === "base") return t("Sans livret");
  if (source === "stat-boost") return t("+1 de création");
  if (source === "advancement") return t("Évolutions");
  const [kind, id] = source.split(":") as [string, string | undefined];
  if (kind === "stat" && id && id in STAT_NAMES) return STAT_NAMES[id as Stat];
  if (kind === "condition" && id && id in CONDITION_NAMES) {
    return t("État {0}", [CONDITION_NAMES[id as Condition]]);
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
