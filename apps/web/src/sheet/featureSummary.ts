/**
 * Résumé lisible de ce qu'apporte une capacité D&D 5e : ses maîtrises, bonus,
 * langues et ressources, puis ses choix.
 *
 * Les capacités du SRD ont une description générée à la conversion ; celles
 * créées dans le workshop ou importées d'un pack n'ont souvent que leurs
 * effets. Ce résumé leur donne un contenu lisible.
 */
import type { LocalizedText } from "@polymorphe/core";
import type { Choice, Dnd5eContentEntry, Effect, Feature } from "@polymorphe/dnd5e";
import {
  ABILITY_NAMES,
  CATEGORY_NAMES,
  DAMAGE_TYPES,
  GRANT_KINDS,
  humanize,
  LANGUAGE_NAMES,
  localize,
  optionLabel,
  SKILL_NAMES,
} from "../i18n.ts";
import { t } from "../translate.ts";
import { BONUS_TARGETS } from "../workshop/EffectsEditor.tsx";

type Find = (id: string) => Dnd5eContentEntry | undefined;

/** Libellé d'une cible d'effet ou d'une option : `skill:arcana`, `weapon:martial`, `armor:light`… */
function targetLabel(target: string, find: Find): string {
  const [family, name = ""] = target.split(":");
  if (family === "skill") return SKILL_NAMES[name as keyof typeof SKILL_NAMES] ?? humanize(name);
  if (family === "save" || family === "ability") {
    return ABILITY_NAMES[name as keyof typeof ABILITY_NAMES] ?? humanize(name);
  }
  if (family === "weapon" || family === "armor" || family === "tool") {
    const item = find(`item:${name}`);
    return item ? localize(item.name) : (CATEGORY_NAMES[name] ?? humanize(name));
  }
  if (family === "item" && find(target)) return localize(find(target)?.name);
  return optionLabel(target);
}

/** Libellé d'un octroi : une langue, une résistance, un sens. */
function grantLabel(kind: string, value: string): string {
  if (kind === "language") return LANGUAGE_NAMES[value] ?? humanize(value);
  if (kind === "resistance" || kind === "immunity") return DAMAGE_TYPES[value] ?? humanize(value);
  return CATEGORY_NAMES[value] ?? humanize(value);
}

/** Phrase décrivant un choix offert par la capacité. */
function choiceLine(choice: Choice, find: Find): string {
  const count = choice.count;
  if (choice.entryType === "feat") return t("{0} don(s) au choix.", [count]);
  const options = choice.features
    ? choice.features.map((option) => localize(option.name))
    : (choice.options ?? []).map((option) => targetLabel(option, find));
  const list = options.join(", ");
  const [effect] = choice.effects;
  if (effect?.type === "grant" && effect.kind === "language") {
    return list
      ? t("{0} langue(s) au choix parmi : {1}.", [count, list])
      : t("{0} langue(s) au choix.", [count]);
  }
  if (effect?.type === "bonus") {
    return list
      ? t("+{0} à {1} caractéristique(s) au choix parmi : {2}.", [effect.value, count, list])
      : t("+{0} à {1} caractéristique(s) au choix.", [effect.value, count]);
  }
  return list
    ? t("{0} au choix parmi : {1}.", [count, list])
    : t("{0} réponse(s) libre(s).", [count]);
}

/** Les lignes du résumé ; vide si la capacité n'a ni effet ni choix. */
export function featureSummary(feature: Feature, find: Find): string[] {
  const effects: readonly Effect[] = feature.effects;
  const lines: string[] = [];
  const proficiencies: string[] = [];
  const saves: string[] = [];
  const abilities: string[] = [];
  const grants = new Map<string, string[]>();
  for (const effect of effects) {
    if (effect.type === "proficiency") {
      const label = targetLabel(effect.target, find);
      const expertise = effect.level === "expertise" ? t(" (expertise)") : "";
      if (effect.target.startsWith("save:")) saves.push(label);
      else proficiencies.push(label + expertise);
    } else if (effect.type === "bonus" && effect.target.startsWith("ability:")) {
      abilities.push(`${targetLabel(effect.target, find)} +${effect.value}`);
    } else if (effect.type === "bonus" || effect.type === "base") {
      const target =
        BONUS_TARGETS.find((option) => option.value === effect.target)?.label ?? effect.target;
      lines.push(
        effect.type === "bonus"
          ? t("Bonus {0} : {1}", [effect.value, target])
          : t("Base {0} : {1}", [effect.value, target]),
      );
    } else if (effect.type === "grant") {
      grants.set(effect.kind, [
        ...(grants.get(effect.kind) ?? []),
        grantLabel(effect.kind, effect.value),
      ]);
    } else if (effect.type === "resource") {
      lines.push(t("Ressource : {0} ({1}).", [localize(effect.name), effect.max]));
    }
  }
  const summary = [
    ...(proficiencies.length > 0 ? [t("Maîtrises : {0}.", [proficiencies.join(", ")])] : []),
    ...(saves.length > 0 ? [t("Jets de sauvegarde : {0}.", [saves.join(", ")])] : []),
    ...(abilities.length > 0 ? [t("Caractéristiques : {0}.", [abilities.join(", ")])] : []),
    ...[...grants].map(([kind, values]) =>
      t("{0} : {1}.", [GRANT_KINDS[kind] ?? humanize(kind), values.join(", ")]),
    ),
    ...lines,
    ...feature.choices.map((choice) => choiceLine(choice, find)),
  ];
  return summary;
}

/**
 * Résumé d'une capacité de la fiche calculée, retrouvée dans le contenu par
 * son identifiant de source : `class:bard#expertise`, ou
 * `class:fighter#fighting-style/defense` pour l'option d'un choix.
 */
export function sourceFeatureSummary(source: string, find: Find): string[] {
  const [entryId = "", path = ""] = source.split("#");
  const [featureId, optionId] = path.split("/");
  const entry = find(entryId);
  if (!entry || !("features" in entry.data)) return [];
  const feature = entry.data.features.find((candidate) => candidate.id === featureId);
  if (!feature) return [];
  if (!optionId) return featureSummary(feature, find);
  const option = feature.choices
    .flatMap((choice) => choice.features ?? [])
    .find((candidate) => candidate.id === optionId);
  // Une option n'a pas de choix à elle : seuls ses effets se résument.
  return option ? featureSummary({ ...feature, effects: option.effects, choices: [] }, find) : [];
}

/** Une capacité de la fiche calculée, telle que l'affichage la lit. */
type SheetFeature = { id: string; name: LocalizedText; description?: LocalizedText };

/** Deux textes localisés bout à bout, en sautant les vides. */
function joinTexts(...texts: (LocalizedText | undefined)[]): LocalizedText | undefined {
  const present = texts.filter((text): text is LocalizedText => Boolean(text?.en || text?.fr));
  if (present.length === 0) return undefined;
  const en = present.map((text) => text.en || text.fr || "").join("\n\n");
  const fr = present.map((text) => text.fr || text.en).join("\n\n");
  return { en, fr };
}

/**
 * Fusionne une capacité à options avec l'option choisie : « Ascendance
 * draconique » et « Ascendance draconique (Noir) » deviennent une seule ligne,
 * au nom de l'option, avec la description des deux. Une capacité dont
 * plusieurs options sont prises garde ses lignes séparées.
 */
export function mergeChosenOptions<Feature extends SheetFeature>(
  features: readonly Feature[],
): Feature[] {
  const optionsOf = (parent: Feature) =>
    features.filter((feature) => feature.id.startsWith(`${parent.id}/`));
  // Les options absorbées par leur capacité ne s'affichent plus à part.
  const absorbed = new Set(
    features.flatMap((feature) => {
      const options = optionsOf(feature);
      return options.length === 1 ? options.map((option) => option.id) : [];
    }),
  );
  return features.flatMap((feature) => {
    if (absorbed.has(feature.id)) return [];
    const options = optionsOf(feature);
    const [option] = options;
    if (options.length !== 1 || !option) return [feature];
    const description = joinTexts(option.description, feature.description);
    // L'identifiant de l'option garde le résumé de ses effets quand il n'y a pas de texte.
    return [{ ...feature, id: option.id, name: option.name, ...(description && { description }) }];
  });
}
