/**
 * Libellés qui dépendent du contenu : noms d'entrées, sources des calculs.
 */
import { slugOf } from "@polymorphe/core";
import type { Ability, Dnd5eContentEntry, ProficiencyLevel, Skill } from "@polymorphe/dnd5e";
import {
  ABILITY_NAMES,
  humanize,
  localize,
  PROFICIENCY_NAMES,
  RESOURCE_NAMES,
  SKILL_NAMES,
} from "../i18n.ts";

type Find = (id: string) => Dnd5eContentEntry | undefined;

/** Nom d'une entrée de contenu, ou son identifiant mis en forme si elle est introuvable. */
export function entryName(find: Find, id: string): string {
  const entry = find(id);
  return entry ? localize(entry.name) : humanize(slugOf(id));
}

/**
 * Traduit la source d'une contribution à un calcul en libellé lisible.
 * Les sources sont des identifiants stables produits par le moteur.
 */
export function sourceLabel(find: Find, source: string): string {
  if (source === "base") return "Base";
  if (source === "hit-dice") return "Dés de vie";
  if (source.startsWith("custom:")) return source.slice("custom:".length) || "Ajustement manuel";

  const [family, name = ""] = source.split(":");
  if (family === "ability") return ABILITY_NAMES[name as Ability] ?? source;
  if (family === "skill") return SKILL_NAMES[name as Skill] ?? source;
  if (family === "proficiency") return PROFICIENCY_NAMES[name as ProficiencyLevel] ?? source;
  if (family === "resource") return RESOURCE_NAMES[name] ?? humanize(name);

  // Une capacité : `class:bard#expertise` donne « Barde : Expertise ». Une
  // option de choix ajoute son nom : `class:fighter#fighting-style/defense`
  // donne « Style de combat : Défense ».
  const [entryId = source, path] = source.split("#");
  const [featureId, optionId] = (path ?? "").split("/");
  const entry = find(entryId);
  if (!entry) return humanize(slugOf(entryId));
  if (featureId && "features" in entry.data) {
    const feature = entry.data.features.find((candidate) => candidate.id === featureId);
    const option = optionId
      ? feature?.choices
          .flatMap((choice) => choice.features ?? [])
          .find((candidate) => candidate.id === optionId)
      : undefined;
    if (option) return localize(option.name);
    if (feature) return `${localize(entry.name)} : ${localize(feature.name)}`;
  }
  return localize(entry.name);
}
