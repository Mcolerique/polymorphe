/**
 * Affichage des entrées D&D 5e dans le workshop : un résumé lisible par type.
 */
import { DAMAGE_TYPES, feetToMeters, humanize, localize, WEAPON_PROPERTIES } from "../i18n.ts";
import type { ItemData, SpellData } from "./editors.tsx";
import { SIZES, type RaceData, type SubraceData } from "./raceEditors.tsx";
import { BONUS_TARGETS, CONDITIONS } from "./EffectsEditor.tsx";

/** Catégorie d'une arme ou d'une armure, au singulier. */
const KIND_CATEGORY: Record<string, string> = {
  simple: "Arme courante",
  martial: "Arme de guerre",
  light: "Armure légère",
  medium: "Armure intermédiaire",
  heavy: "Armure lourde",
};

/** Abréviations françaises des monnaies. */
const COIN_NAMES: Record<string, string> = { pp: "pp", gp: "po", ep: "pe", sp: "pa", cp: "pc" };

/** Raretés des objets magiques. */
const RARITY_NAMES: Record<string, string> = {
  common: "courant",
  uncommon: "peu courant",
  rare: "rare",
  "very-rare": "très rare",
  legendary: "légendaire",
  artifact: "artefact",
  varies: "variable",
};

/** Résumé lisible d'un objet. */
export function ItemDetails({ data }: { data: ItemData }) {
  const lines: string[] = [];
  if (data.kind === "weapon") {
    lines.push(
      `${KIND_CATEGORY[data.category] ?? data.category}${data.ranged ? ", à distance" : ""}`,
      data.damage
        ? `Dégâts : ${data.damage.dice} ${DAMAGE_TYPES[data.damage.type] ?? data.damage.type}`
        : "Pas de dégâts",
    );
    if (data.properties.length > 0) {
      lines.push(
        `Propriétés : ${data.properties.map((property) => WEAPON_PROPERTIES[property] ?? property).join(", ")}`,
      );
    }
    if (data.range && (data.ranged || data.range.long)) {
      lines.push(
        `Portée : ${feetToMeters(data.range.normal)} m${data.range.long ? ` / ${feetToMeters(data.range.long)} m` : ""}`,
      );
    }
    if (data.magicBonus) lines.push(`Bonus magique : +${data.magicBonus}`);
  }
  if (data.kind === "armor") {
    lines.push(
      `${KIND_CATEGORY[data.category] ?? data.category}, CA ${data.ac}${
        data.dexCap === undefined
          ? " + Dextérité"
          : data.dexCap > 0
            ? ` + Dextérité (${data.dexCap} max)`
            : ""
      }`,
    );
  }
  if (data.kind === "shield") lines.push(`Bouclier : +${data.ac} à la CA`);
  lines.push(`Poids : ${Math.round(data.weight * 0.5 * 10) / 10} kg`);
  if (data.cost)
    lines.push(`Prix : ${data.cost.quantity} ${COIN_NAMES[data.cost.unit] ?? data.cost.unit}`);
  if (data.rarity) lines.push(`Rareté : ${RARITY_NAMES[data.rarity] ?? humanize(data.rarity)}`);
  if (data.requiresAttunement) lines.push("Demande une harmonisation");
  if (data.container) lines.push("Contenant");
  const target = (value: string) =>
    BONUS_TARGETS.find((option) => option.value === value)?.label ?? value;
  return (
    <>
      <ul className="text-sm">
        {lines.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
      {data.effects.length > 0 && (
        <>
          <p className="mt-3 text-sm font-medium">Effets</p>
          <ul className="text-sm">
            {data.effects.map((effect, index) => (
              <li key={index}>
                {effect.type === "bonus" && `Bonus ${effect.value} : ${target(effect.target)}`}
                {effect.type === "base" && `Base ${effect.value} : ${target(effect.target)}`}
                {effect.type === "proficiency" &&
                  `Maîtrise : ${humanize(effect.target.split(":")[1] ?? "")}`}
                {effect.type === "grant" && `${humanize(effect.kind)} : ${humanize(effect.value)}`}
                {effect.type === "resource" &&
                  `Ressource : ${localize(effect.name)} (${effect.max})`}
                {effect.type === "flag" && `Mécanique : ${effect.id}`}
                {"when" in effect && effect.when && (
                  <span className="text-neutral-500">
                    {" "}
                    ·{" "}
                    {CONDITIONS.find((option) => option.value === effect.when)?.label ??
                      effect.when}
                  </span>
                )}
              </li>
            ))}
          </ul>
        </>
      )}
      {data.description && (
        <p className="mt-3 text-sm whitespace-pre-line text-neutral-700">
          {localize(data.description)}
        </p>
      )}
    </>
  );
}

/** Liste lisible des capacités d'une race, d'une sous-race, d'un don ou d'un historique. */
export function FeatureList({ features }: { features: RaceData["features"] }) {
  return (
    <ul className="mt-2 flex flex-col gap-2 text-sm">
      {features.map((feature) => (
        <li key={feature.id}>
          <span className="font-medium">{localize(feature.name)}</span>
          {feature.level > 1 && (
            <span className="text-xs text-neutral-500"> · dès le niveau {feature.level}</span>
          )}
          {(feature.effects.length > 0 || feature.choices.length > 0) && (
            <span className="text-xs text-neutral-500">
              {" "}
              · {feature.effects.length} effet{feature.effects.length > 1 ? "s" : ""},{" "}
              {feature.choices.length} choix
            </span>
          )}
          {feature.description && (
            <p className="whitespace-pre-line text-neutral-700">{localize(feature.description)}</p>
          )}
        </li>
      ))}
    </ul>
  );
}

/** Résumé lisible d'une race. */
export function RaceDetails({ data }: { data: RaceData }) {
  return (
    <>
      <p className="text-sm text-neutral-600">
        Vitesse {Math.round(data.speed * 0.3 * 10) / 10} m
        {data.size &&
          ` · taille ${(SIZES.find((size) => size.value === data.size)?.label ?? data.size).toLowerCase()}`}
      </p>
      {data.description && (
        <p className="mt-2 text-sm whitespace-pre-line text-neutral-700">
          {localize(data.description)}
        </p>
      )}
      <FeatureList features={data.features} />
    </>
  );
}

/** Résumé lisible d'une sous-race. */
export function SubraceDetails({ data, raceName }: { data: SubraceData; raceName: string }) {
  return (
    <>
      <p className="text-sm text-neutral-600">Sous-race de : {raceName}</p>
      {data.description && (
        <p className="mt-2 text-sm whitespace-pre-line text-neutral-700">
          {localize(data.description)}
        </p>
      )}
      <FeatureList features={data.features} />
    </>
  );
}

/** Résumé lisible d'un sort. */
export function SpellDetails({ data }: { data: SpellData }) {
  return (
    <>
      <p className="text-sm text-neutral-600">
        {data.level === 0 ? "Sort mineur" : `Niveau ${data.level}`} · {humanize(data.school)}
        {data.concentration && " · concentration"}
        {data.ritual && " · rituel"}
      </p>
      <p className="text-sm">
        {localize(data.castingTime)} · {localize(data.range)} · {localize(data.duration)} ·{" "}
        {data.components.join(", ")}
        {data.material && ` (${localize(data.material)})`}
      </p>
      <p className="mt-3 text-sm whitespace-pre-line text-neutral-700">
        {localize(data.description)}
      </p>
      {data.higherLevels && (
        <p className="mt-2 text-sm whitespace-pre-line text-neutral-700">
          {localize(data.higherLevels)}
        </p>
      )}
    </>
  );
}
