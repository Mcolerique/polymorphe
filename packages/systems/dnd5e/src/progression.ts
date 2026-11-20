/**
 * Outils de la montée de niveau : prérequis, sorts à apprendre et comparaison
 * avant / après.
 */
import type { LocalizedText } from "@polymorphe/core";
import type { Dnd5eDerived } from "./compute.ts";
import type { Spellcasting } from "./content.ts";
import { PACT_SLOTS, SPELL_SLOTS, type Ability, type CasterProgression } from "./rules.ts";

/** Prérequis tels que décrits par le contenu : tous les groupes, l'un des minimums de chaque. */
export type Prerequisites = readonly (readonly { ability: Ability; minimum: number }[])[];

/** Indique si des scores de caractéristiques remplissent des prérequis. */
export function meetsPrerequisites(
  prerequisites: Prerequisites,
  scores: Record<Ability, number>,
): boolean {
  return prerequisites.every((anyOf) =>
    anyOf.some(({ ability, minimum }) => scores[ability] >= minimum),
  );
}

/** Scores finaux d'une fiche calculée, pour vérifier des prérequis. */
export function scoresOf(sheet: Dnd5eDerived): Record<Ability, number> {
  return Object.fromEntries(
    Object.entries(sheet.abilities).map(([ability, value]) => [ability, value.score.total]),
  ) as Record<Ability, number>;
}

/** Une valeur qui change, avant et après. */
export type Change<Value> = { before: Value; after: Value };

/** Ce qu'une montée de niveau change sur la fiche. Seuls les éléments modifiés sont présents. */
export type SheetChanges = {
  level: Change<number>;
  hpMax?: Change<number>;
  proficiencyBonus?: Change<number>;
  abilities: ({ ability: Ability } & Change<number>)[];
  /** Emplacements de sorts, par niveau d'emplacement. */
  slots: ({ level: number } & Change<number>)[];
  pact?: Change<{ count: number; slotLevel: number } | undefined>;
  resources: ({ id: string; name?: LocalizedText } & Change<number>)[];
  /** Capacités qui n'existaient pas avant. */
  newFeatures: { id: string; name: LocalizedText; description?: LocalizedText }[];
};

/** Compare deux fiches calculées, typiquement avant et après une montée de niveau. */
export function compareSheets(before: Dnd5eDerived, after: Dnd5eDerived): SheetChanges {
  const changed = <Value>(a: Value, b: Value): Change<Value> | undefined =>
    a === b ? undefined : { before: a, after: b };

  const abilities = (Object.keys(after.abilities) as Ability[]).flatMap((ability) => {
    const a = before.abilities[ability].score.total;
    const b = after.abilities[ability].score.total;
    return a === b ? [] : [{ ability, before: a, after: b }];
  });

  const slotLevels = new Set([
    ...Object.keys(before.spellcasting.slots),
    ...Object.keys(after.spellcasting.slots),
  ]);
  const slots = [...slotLevels]
    .map(Number)
    .sort((a, b) => a - b)
    .flatMap((level) => {
      const a = before.spellcasting.slots[level] ?? 0;
      const b = after.spellcasting.slots[level] ?? 0;
      return a === b ? [] : [{ level, before: a, after: b }];
    });

  const beforePact = before.spellcasting.pact;
  const afterPact = after.spellcasting.pact;
  const pactChanged =
    beforePact?.count !== afterPact?.count || beforePact?.slotLevel !== afterPact?.slotLevel;

  const resources = after.resources.flatMap((resource) => {
    const previous = before.resources.find((candidate) => candidate.id === resource.id);
    const a = previous?.max.total ?? 0;
    const b = resource.max.total;
    return a === b ? [] : [{ id: resource.id, name: resource.name, before: a, after: b }];
  });

  const known = new Set(before.features.map((feature) => feature.id));

  return {
    level: { before: before.level, after: after.level },
    ...(changed(before.hpMax.total, after.hpMax.total)
      ? { hpMax: { before: before.hpMax.total, after: after.hpMax.total } }
      : {}),
    ...(changed(before.proficiencyBonus, after.proficiencyBonus)
      ? { proficiencyBonus: { before: before.proficiencyBonus, after: after.proficiencyBonus } }
      : {}),
    abilities,
    slots,
    ...(pactChanged ? { pact: { before: beforePact, after: afterPact } } : {}),
    resources,
    newFeatures: after.features.filter((feature) => !known.has(feature.id)),
  };
}

/**
 * Plus haut niveau de sort qu'une classe permet d'apprendre à un niveau de
 * classe donné, comme si c'était la seule classe du personnage (règle du
 * multiclassage pour les sorts connus). 0 : aucun sort de niveau 1 ou plus.
 */
export function maxSpellLevel(progression: CasterProgression, classLevel: number): number {
  const level = Math.min(Math.max(classLevel, 0), 20);
  if (level === 0) return 0;
  if (progression === "pact") return PACT_SLOTS[level - 1]?.[1] ?? 0;
  // Les demi-lanceurs et tiers de lanceur seuls arrondissent au supérieur.
  const divisor = progression === "full" ? 1 : progression === "half" ? 2 : 3;
  const casterLevel = level < divisor ? 0 : Math.ceil(level / divisor);
  return SPELL_SLOTS[casterLevel - 1]?.length ?? 0;
}

/** Sorts qu'un niveau de classe permet d'apprendre, d'après les tables de la classe. */
export type SpellsToLearn = {
  /** Sorts mineurs encore à apprendre. */
  cantrips: number;
  /** Sorts de niveau 1 ou plus encore à apprendre. */
  spells: number;
  /** Plus haut niveau de sort accessible. */
  maxLevel: number;
};

/**
 * Ce qu'il reste à apprendre à un niveau de classe : l'écart entre la table
 * de la classe et les sorts déjà rattachés à cette classe. Jamais négatif.
 */
export function spellsToLearn(
  spellcasting: Spellcasting,
  classLevel: number,
  known: { cantrips: number; spells: number },
): SpellsToLearn {
  const at = (table: readonly number[] | undefined) => table?.[classLevel - 1] ?? 0;
  return {
    cantrips: Math.max(at(spellcasting.cantripsKnown) - known.cantrips, 0),
    spells: Math.max(at(spellcasting.spellsKnown) - known.spells, 0),
    maxLevel: maxSpellLevel(spellcasting.progression, classLevel),
  };
}
