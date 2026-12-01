/**
 * Affichage des entrées D&D 5e dans le workshop : un résumé lisible par type.
 */
import { DAMAGE_TYPES, feetToMeters, humanize, localize, WEAPON_PROPERTIES } from "../i18n.ts";
import type { ItemData, SpellData } from "./editors.tsx";
import { SIZES, type RaceData, type SubraceData } from "./raceEditors.tsx";
import { BONUS_TARGETS, CONDITIONS } from "./EffectsEditor.tsx";
import { t } from "../translate.ts";

/** Catégorie d'une arme ou d'une armure, au singulier. */
const KIND_CATEGORY: Record<string, string> = {
  simple: t("Arme courante"),
  martial: t("Arme de guerre"),
  light: t("Armure légère"),
  medium: t("Armure intermédiaire"),
  heavy: t("Armure lourde"),
};

/** Abréviations françaises des monnaies. */
const COIN_NAMES: Record<string, string> = {
  pp: "pp",
  gp: t("po"),
  ep: t("pe"),
  sp: t("pa"),
  cp: t("pc"),
};

/** Raretés des objets magiques. */
const RARITY_NAMES: Record<string, string> = {
  common: "courant",
  uncommon: t("peu courant"),
  rare: "rare",
  "very-rare": t("très rare"),
  legendary: t("légendaire"),
  artifact: "artefact",
  varies: "variable",
};

/** Résumé lisible d'un objet. */
export function ItemDetails({ data }: { data: ItemData }) {
  const lines: string[] = [];
  if (data.kind === "weapon") {
    lines.push(
      `${KIND_CATEGORY[data.category] ?? data.category}${data.ranged ? t(", à distance") : ""}`,
      data.damage
        ? t("Dégâts : {0} {1}", [
            data.damage.dice,
            DAMAGE_TYPES[data.damage.type] ?? data.damage.type,
          ])
        : t("Pas de dégâts"),
    );
    if (data.properties.length > 0) {
      lines.push(
        t("Propriétés : {0}", [
          data.properties.map((property) => WEAPON_PROPERTIES[property] ?? property).join(", "),
        ]),
      );
    }
    if (data.range && (data.ranged || data.range.long)) {
      lines.push(
        t("Portée : {0} m{1}", [
          feetToMeters(data.range.normal),
          data.range.long ? ` / ${feetToMeters(data.range.long)} m` : "",
        ]),
      );
    }
    if (data.magicBonus) lines.push(t("Bonus magique : +{0}", [data.magicBonus]));
  }
  if (data.kind === "armor") {
    lines.push(
      t("{0}, CA {1}{2}", [
        KIND_CATEGORY[data.category] ?? data.category,
        data.ac,
        data.dexCap === undefined
          ? t(" + Dextérité")
          : data.dexCap > 0
            ? t(" + Dextérité ({0} max)", [data.dexCap])
            : "",
      ]),
    );
  }
  if (data.kind === "shield") lines.push(t("Bouclier : +{0} à la CA", [data.ac]));
  lines.push(t("Poids : {0} kg", [Math.round(data.weight * 0.5 * 10) / 10]));
  if (data.cost)
    lines.push(
      t("Prix : {0} {1}", [data.cost.quantity, COIN_NAMES[data.cost.unit] ?? data.cost.unit]),
    );
  if (data.rarity)
    lines.push(t("Rareté : {0}", [RARITY_NAMES[data.rarity] ?? humanize(data.rarity)]));
  if (data.requiresAttunement) lines.push(t("Demande une harmonisation"));
  if (data.container) lines.push(t("Contenant"));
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
          <p className="mt-3 text-sm font-medium">{t("Effets")}</p>
          <ul className="text-sm">
            {data.effects.map((effect, index) => (
              <li key={index}>
                {effect.type === "bonus" &&
                  t("Bonus {0} : {1}", [effect.value, target(effect.target)])}
                {effect.type === "base" &&
                  t("Base {0} : {1}", [effect.value, target(effect.target)])}
                {effect.type === "proficiency" &&
                  t("Maîtrise : {0}", [humanize(effect.target.split(":")[1] ?? "")])}
                {effect.type === "grant" &&
                  t("{0} : {1}", [humanize(effect.kind), humanize(effect.value)])}
                {effect.type === "resource" &&
                  t("Ressource : {0} ({1})", [localize(effect.name), effect.max])}
                {effect.type === "flag" && t("Mécanique : {0}", [effect.id])}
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
            <span className="text-xs text-neutral-500">
              {" "}
              {t("· dès le niveau")} {feature.level}
            </span>
          )}
          {(feature.effects.length > 0 || feature.choices.length > 0) && (
            <span className="text-xs text-neutral-500">
              {" "}
              · {feature.effects.length} {t("effet")}
              {feature.effects.length > 1 ? "s" : ""}, {feature.choices.length} {t("choix")}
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
        {t("Vitesse")} {Math.round(data.speed * 0.3 * 10) / 10} m
        {data.size &&
          t(" · taille {0}", [
            (SIZES.find((size) => size.value === data.size)?.label ?? data.size).toLowerCase(),
          ])}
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
      <p className="text-sm text-neutral-600">
        {t("Sous-race de :")} {raceName}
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

/** Résumé lisible d'un sort. */
export function SpellDetails({ data }: { data: SpellData }) {
  return (
    <>
      <p className="text-sm text-neutral-600">
        {data.level === 0 ? t("Sort mineur") : t("Niveau {0}", [data.level])} ·{" "}
        {humanize(data.school)}
        {data.concentration && t(" · concentration")}
        {data.ritual && t(" · rituel")}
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
