/**
 * Règles de l'assistant de création D&D 5e, sans interface : tri des choix,
 * achat de points, reconstruction des niveaux et sorts restant à choisir.
 */
import type { ContentPack } from "@polymorphe/core";
import {
  ABILITIES,
  dnd5e,
  reduce,
  spellsToLearn,
  type Ability,
  type Dnd5eCharacter,
  type Dnd5eContentEntry,
  type Dnd5eDerived,
  type OfferedChoice,
  type Spellcasting,
} from "@polymorphe/dnd5e";

/**
 * Un choix de maîtrise : compétences, outils, armes ou langues. Il se règle à
 * l'étape Maîtrises ; les autres choix restent avec leur race ou leur classe.
 * L'expertise, qui renforce une maîtrise, est une capacité de classe.
 */
export function isProficiencyChoice(offered: OfferedChoice): boolean {
  const { choice } = offered;
  if (choice.entryType || choice.features) return false;
  const [effect] = choice.effects;
  if (effect?.type === "grant") return effect.kind === "language";
  return effect?.type === "proficiency" && effect.level !== "expertise";
}

/**
 * Nombre de choix restés sans réponse. Les alternatives d'un même groupe
 * (augmenter ses caractéristiques ou prendre un don) comptent pour un.
 */
export function unansweredCount(choices: readonly OfferedChoice[]): number {
  const groups = new Map<string, boolean>();
  let count = 0;
  for (const offered of choices) {
    const complete = offered.values.length >= offered.choice.count;
    if (!offered.choice.group) {
      if (!complete) count++;
      continue;
    }
    const owner = "index" in offered.owner ? offered.owner.index : "";
    const key = `${offered.owner.kind}/${owner}/${offered.source}/${offered.choice.group}`;
    groups.set(key, (groups.get(key) ?? false) || complete);
  }
  return count + [...groups.values()].filter((complete) => !complete).length;
}

/** Coût de chaque score à l'achat de points (scores de 8 à 15). */
const POINT_COSTS: Record<number, number> = {
  8: 0,
  9: 1,
  10: 2,
  11: 3,
  12: 4,
  13: 5,
  14: 7,
  15: 9,
};
/** Points à dépenser à l'achat de points. */
export const POINT_BUDGET = 27;
/** La répartition standard : six valeurs à attribuer. */
export const STANDARD_ARRAY = [15, 14, 13, 12, 10, 8];

/** Points dépensés à l'achat de points ; `undefined` si un score sort de 8 à 15. */
export function pointsSpent(scores: Record<Ability, number>): number | undefined {
  let total = 0;
  for (const ability of ABILITIES) {
    const cost = POINT_COSTS[scores[ability]];
    if (cost === undefined) return undefined;
    total += cost;
  }
  return total;
}

/**
 * Donne au personnage `level` niveaux de la classe. Si la classe ne change
 * pas, les niveaux déjà pris (et leurs choix) sont gardés ; sinon tout repart
 * de zéro, et les sorts de classe sont retirés. Les points de vie sont ceux du
 * dé au maximum au niveau 1, puis la moyenne ; le personnage commence en
 * pleine forme.
 */
export function withLevels(
  character: Dnd5eCharacter,
  classEntry: Dnd5eContentEntry | undefined,
  level: number,
  content: ContentPack<Dnd5eContentEntry>,
): Dnd5eCharacter {
  let next = character;
  const target = classEntry?.type === "class" ? Math.min(Math.max(level, 1), 20) : 0;
  if (!next.levels.every((entry) => entry.class.id === classEntry?.id)) {
    next = {
      ...next,
      levels: [],
      spells: next.spells.filter((spell) => spell.source.kind !== "class"),
    };
  }
  while (next.levels.length > target) next = reduce(next, { type: "removeLastLevel" }, content);
  if (classEntry?.type === "class") {
    const die = classEntry.data.hitDie;
    while (next.levels.length < target) {
      const value = next.levels.length === 0 ? die : die / 2 + 1;
      next = reduce(
        next,
        {
          type: "levelUp",
          class: { id: classEntry.id, revision: classEntry.revision },
          hp: { mode: "average", value },
          choices: {},
        },
        content,
      );
    }
  }
  const hpMax = dnd5e.compute(next, content).hpMax.total;
  return { ...next, state: { ...next.state, hp: { ...next.state.hp, current: hpMax } } };
}

/**
 * Sorts restant à choisir, par classe de lanceur : l'écart entre les tables
 * de la classe et les sorts qui lui sont rattachés. `spellcastingOf` donne la
 * magie d'une classe (la sienne, ou celle de sa sous-classe).
 */
export function missingSpells(
  character: Dnd5eCharacter,
  sheet: Dnd5eDerived,
  find: (id: string) => Dnd5eContentEntry | undefined,
  spellcastingOf: (classId: string) => Spellcasting | undefined,
): { classId: string; cantrips: number; spells: number }[] {
  return sheet.spellcasting.classes.flatMap(({ classId }) => {
    const spellcasting = spellcastingOf(classId);
    if (!spellcasting) return [];
    let cantrips = 0;
    let spells = 0;
    for (const spell of character.spells) {
      if (spell.source.kind !== "class" || spell.source.classId !== classId) continue;
      const entry = find(spell.spellRef.id);
      if (entry?.type === "spell" && entry.data.level === 0) cantrips++;
      else spells++;
    }
    const missing = spellsToLearn(spellcasting, sheet.classLevels[classId] ?? 0, {
      cantrips,
      spells,
    });
    return missing.cantrips > 0 || missing.spells > 0
      ? [{ classId, cantrips: missing.cantrips, spells: missing.spells }]
      : [];
  });
}
