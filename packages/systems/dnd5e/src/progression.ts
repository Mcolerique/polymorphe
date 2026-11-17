/**
 * Outils de la montée de niveau : prérequis et comparaison avant / après.
 */
import type { LocalizedText } from "@polymorphe/core";
import type { Dnd5eDerived } from "./compute.ts";
import type { Ability } from "./rules.ts";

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
