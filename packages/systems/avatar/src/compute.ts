/**
 * Calcul de la fiche Avatar Legends.
 *
 * Fonction pure, qui ne lève jamais d'erreur sur un contenu manquant : le
 * problème est signalé dans `warnings`. Ordre du calcul :
 *   1. livret (caractéristiques de départ, principes) ;
 *   2. caractéristiques : livret, +1 de création, évolutions, manœuvres ;
 *   3. principes, d'après l'équilibre ;
 *   4. manœuvres de base et approches, avec les malus des états ;
 *   5. manœuvres et techniques prises, progression, création.
 */
import {
  evaluateFormula,
  FormulaError,
  sumParts,
  type Computed,
  type ContentPack,
  type LocalizedText,
  type Part,
  type Ref,
} from "@polymorphe/core";
import type { AvatarCharacter } from "./character.ts";
import type { AvatarContentEntry, EntryOf, Move } from "./content.ts";
import {
  APPROACH_IDS,
  APPROACHES,
  BASIC_MOVE_IDS,
  BASIC_MOVES,
  CONDITION_PENALTY,
  CONDITIONS,
  CREATION,
  GROWTH_PER_ADVANCEMENT,
  STAT_MAX,
  STAT_MAX_ADVANCEMENT,
  STATS,
  type Approach,
  type BasicMove,
  type Condition,
  type Mastery,
  type Stat,
} from "./rules.ts";

/** Problème rencontré pendant le calcul, sans l'interrompre. */
export type Warning = {
  code:
    | "missing-content" // une référence ne correspond à aucune entrée
    | "missing-move" // une manœuvre absente de son livret
    | "bad-formula" // un effet n'a pas pu être évalué
    | "unknown-target" // un effet ou une valeur forcée vise une cible inconnue
    | "stat-max"; // une caractéristique dépasse son maximum
  detail: string;
};

/** Écart aux règles de création. Signalé, jamais bloquant. */
export type CreationProblem =
  | { code: "no-playbook" }
  | { code: "no-stat-boost" }
  | { code: "moves"; expected: number; chosen: number };

/** Une manœuvre de base : sa caractéristique, et les états qui la pénalisent. */
export type BasicMoveLine = {
  move: BasicMove;
  /** Absent pour les manœuvres d'équilibre, jouées avec un principe. */
  stat?: Stat;
  /** Bonus du test : caractéristique et malus des états cochés. */
  bonus?: Computed;
  /** États cochés qui pénalisent cette manœuvre. */
  penalizedBy: Condition[];
};

/** Une manœuvre prise, avec son texte. */
export type MoveLine = {
  playbookId: string;
  moveId: string;
  name: LocalizedText;
  description?: LocalizedText;
  /** Vraie pour une manœuvre du livret du personnage. */
  ownPlaybook: boolean;
};

/** Une technique prise. */
export type TechniqueLine = {
  index: number;
  ref: Ref;
  name: LocalizedText;
  mastery: Mastery;
  approach?: Approach;
  description?: LocalizedText;
};

/** La fiche calculée. Jamais stockée. */
export type AvatarDerived = {
  playbook?: { id: string; name: LocalizedText; feature: EntryOf<"playbook">["data"]["feature"] };
  stats: Record<Stat, Computed>;
  /** Les deux principes et leur valeur, d'après l'équilibre. */
  principles: [{ name: LocalizedText; value: number }, { name: LocalizedText; value: number }];
  balance: { value: number; center: number };
  basicMoves: BasicMoveLine[];
  /**
   * Approches d'une passe d'armes : les caractéristiques possibles du test de
   * posture, et la meilleure.
   */
  approaches: { approach: Approach; stats: Stat[]; bonus: Computed }[];
  moves: MoveLine[];
  techniques: TechniqueLine[];
  growth: { marked: number; needed: number; advancementReady: boolean };
  /** Moment d'équilibre : débloqué et pas encore utilisé, et utilisable maintenant (au centre). */
  moment: { available: boolean; usable: boolean };
  balanceLost: boolean;
  creation: { problems: CreationProblem[] };
  warnings: Warning[];
};

export function compute(
  character: AvatarCharacter,
  content: ContentPack<AvatarContentEntry>,
): AvatarDerived {
  const warnings: Warning[] = [];
  const overrides = new Map(character.overrides.map(({ target, value }) => [target, value]));
  const used = new Set<string>();
  const applyOverride = (target: string, value: Computed): Computed => {
    const forced = overrides.get(target);
    if (forced === undefined) return value;
    used.add(target);
    return { total: forced, parts: value.parts, overridden: true };
  };

  /** Cherche un livret, en signalant celui qui manque. */
  const playbookOf = (ref: Ref): EntryOf<"playbook"> | undefined => {
    const entry = content.get(ref);
    if (entry?.type === "playbook") return entry;
    warnings.push({ code: "missing-content", detail: `${ref.id}@${ref.revision}` });
    return undefined;
  };

  // ── 1. Livret ──
  const playbook = character.playbook ? playbookOf(character.playbook) : undefined;

  // ── Manœuvres prises (leurs effets comptent dans les caractéristiques) ──
  // La manœuvre elle-même (pour ses effets) et la ligne affichée sur la fiche.
  const moves: { move: Move; line: MoveLine }[] = [];
  for (const taken of character.moves) {
    const source =
      character.playbook && taken.playbook.id === character.playbook.id
        ? playbook
        : playbookOf(taken.playbook);
    if (!source) continue;
    const move = source.data.moves.find((candidate) => candidate.id === taken.moveId);
    if (!move) {
      warnings.push({ code: "missing-move", detail: `${source.id}#${taken.moveId}` });
      continue;
    }
    moves.push({
      move,
      line: {
        playbookId: source.id,
        moveId: move.id,
        name: move.name,
        ...(move.description && { description: move.description }),
        ownPlaybook: source.id === playbook?.id,
      },
    });
  }

  // ── 2. Caractéristiques ──
  // Bonus des manœuvres, calculés une fois : un effet fautif n'est signalé qu'une fois.
  const moveBonuses: { stat: Stat; part: Part }[] = [];
  for (const { move, line } of moves) {
    const source = `${line.playbookId}#${move.id}`;
    for (const effect of move.effects) {
      if (effect.type !== "bonus") continue;
      const stat = effect.target.slice("stat:".length) as Stat;
      if (!effect.target.startsWith("stat:") || !STATS.includes(stat)) {
        warnings.push({ code: "unknown-target", detail: `${source} → ${effect.target}` });
        continue;
      }
      try {
        moveBonuses.push({
          stat,
          part: { source, value: evaluateFormula(effect.value, () => undefined) },
        });
      } catch (error) {
        if (!(error instanceof FormulaError)) throw error;
        warnings.push({ code: "bad-formula", detail: `${source} : ${effect.value}` });
      }
    }
  }
  const statBonuses = (stat: Stat): Part[] =>
    moveBonuses.filter((bonus) => bonus.stat === stat).map((bonus) => bonus.part);
  const stats = {} as Record<Stat, Computed>;
  for (const stat of STATS) {
    const advanced = character.advancements.filter(
      (advancement) => advancement.kind === "stat" && advancement.stat === stat,
    ).length;
    const parts: Part[] = [
      { source: playbook?.id ?? "base", value: playbook?.data.stats[stat] ?? 0 },
      { source: "stat-boost", value: character.statBoost === stat ? 1 : 0 },
      { source: "advancement", value: advanced },
    ];
    // Les évolutions ne montent pas au-delà de +2 ; certaines manœuvres vont jusqu'à +3.
    const withoutMoves = sumParts(parts).total;
    if (advanced > 0 && withoutMoves > STAT_MAX_ADVANCEMENT) {
      warnings.push({ code: "stat-max", detail: stat });
    }
    const computed = sumParts([...parts, ...statBonuses(stat)]);
    if (computed.total > STAT_MAX) warnings.push({ code: "stat-max", detail: stat });
    stats[stat] = applyOverride(`stat:${stat}`, computed);
  }

  // ── 3. Principes ──
  const names = playbook?.data.principles ?? [{ en: "Principle 1" }, { en: "Principle 2" }];
  const { value, center } = character.balance;

  // ── 4. Manœuvres de base et approches ──
  const penaltiesFor = (move: BasicMove): Condition[] =>
    character.state.conditions.filter((condition) =>
      (CONDITIONS[condition] as readonly BasicMove[]).includes(move),
    );
  const basicMoves: BasicMoveLine[] = BASIC_MOVE_IDS.map((move) => {
    const stat = BASIC_MOVES[move];
    const penalizedBy = penaltiesFor(move);
    if (!stat) return { move, penalizedBy };
    return {
      move,
      stat,
      penalizedBy,
      bonus: sumParts([
        { source: `stat:${stat}`, value: stats[stat].total },
        ...penalizedBy.map((condition) => ({
          source: `condition:${condition}`,
          value: CONDITION_PENALTY,
        })),
      ]),
    };
  });
  const approaches = APPROACH_IDS.map((approach) => {
    const options = [...APPROACHES[approach]] as Stat[];
    // Au choix du joueur : on propose la meilleure.
    const best = options.reduce((a, b) => (stats[b].total > stats[a].total ? b : a));
    return {
      approach,
      stats: options,
      bonus: sumParts([{ source: `stat:${best}`, value: stats[best].total }]),
    };
  });

  // ── 5. Techniques, progression, création ──
  const techniques: TechniqueLine[] = character.techniques.flatMap(({ ref, mastery }, index) => {
    const entry = content.get(ref);
    if (entry?.type !== "technique") {
      warnings.push({ code: "missing-content", detail: `${ref.id}@${ref.revision}` });
      return [{ index, ref, name: { en: ref.id }, mastery }];
    }
    return [
      {
        index,
        ref,
        name: entry.name,
        mastery,
        approach: entry.data.approach,
        ...(entry.data.description && { description: entry.data.description }),
      },
    ];
  });

  const problems: CreationProblem[] = [];
  if (!character.playbook) problems.push({ code: "no-playbook" });
  if (!character.statBoost) problems.push({ code: "no-stat-boost" });
  // Les manœuvres prises en évolution ne comptent pas dans celles de la création.
  const advancedMoves = character.advancements.filter((a) => a.kind === "playbook_move").length;
  const ownMoves = moves.filter((taken) => taken.line.ownPlaybook).length - advancedMoves;
  if (character.playbook && ownMoves !== CREATION.moves) {
    problems.push({ code: "moves", expected: CREATION.moves, chosen: Math.max(0, ownMoves) });
  }

  const result: AvatarDerived = {
    ...(playbook && {
      playbook: { id: playbook.id, name: playbook.name, feature: playbook.data.feature },
    }),
    stats,
    principles: [
      { name: names[0], value },
      { name: names[1], value: -value },
    ],
    balance: { value, center },
    basicMoves,
    approaches,
    moves: moves.map((taken) => taken.line),
    techniques,
    growth: {
      marked: character.state.growth,
      needed: GROWTH_PER_ADVANCEMENT,
      advancementReady: character.state.growth >= GROWTH_PER_ADVANCEMENT,
    },
    moment: (() => {
      const unlocked = character.advancements.filter((a) => a.kind === "moment").length;
      const available = unlocked > character.state.momentsUsed;
      return { available, usable: available && value === center };
    })(),
    balanceLost: character.state.balanceLost,
    creation: { problems },
    warnings,
  };
  for (const target of overrides.keys()) {
    if (!used.has(target)) warnings.push({ code: "unknown-target", detail: target });
  }
  return result;
}
