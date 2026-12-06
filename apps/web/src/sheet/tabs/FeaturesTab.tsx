import { CATEGORY_NAMES, DAMAGE_TYPES, GRANT_KINDS, humanize, LANGUAGE_NAMES } from "../../i18n.ts";
import type { Dnd5eContentEntry, Dnd5eDerived } from "@polymorphe/dnd5e";
import { SectionTitle } from "../../ui.tsx";
import { useSheet } from "../context.ts";
import { FeatureLine } from "../FeatureLine.tsx";
import { mergeChosenOptions } from "../featureSummary.ts";
import { entryName } from "../labels.ts";
import { t } from "../../translate.ts";

/**
 * Maîtrises d'armures, d'armes et d'outils, langues et autres octrois, par
 * groupe : « Armes : Armes courantes, Arbalète de poing ». Les groupes vides
 * sont omis. Sert à la fiche et à la fiche imprimée.
 */
export function proficiencyGroups(
  sheet: Dnd5eDerived,
  find: (id: string) => Dnd5eContentEntry | undefined,
): { label: string; values: string[] }[] {
  // Octrois regroupés par famille : langues, résistances, sens.
  const grants = new Map<string, string[]>();
  for (const grant of sheet.grants) {
    const label =
      LANGUAGE_NAMES[grant.value] ??
      CATEGORY_NAMES[grant.value] ??
      DAMAGE_TYPES[grant.value] ??
      humanize(grant.value);
    grants.set(grant.kind, [...(grants.get(grant.kind) ?? []), label]);
  }
  // Une arme ou une armure précise porte un nom ; une catégorie est mise en forme.
  const named = (prefix: string, values: string[]) =>
    values.map((value) => {
      if (find(`${prefix}:${value}`)) return entryName(find, `${prefix}:${value}`);
      return CATEGORY_NAMES[value] ?? humanize(value);
    });
  return [
    { label: t("Armures"), values: named("item", sheet.proficiencies.armor) },
    { label: t("Armes"), values: named("item", sheet.proficiencies.weapons) },
    { label: t("Outils"), values: named("item", sheet.proficiencies.tools) },
    ...[...grants].map(([kind, values]) => ({
      label: GRANT_KINDS[kind] ?? humanize(kind),
      values,
    })),
  ]
    .filter((group) => group.values.length > 0)
    .map((group) => ({ ...group, values: [...new Set(group.values)] }));
}

/** Maîtrises d'armures, d'armes et d'outils, langues et autres octrois. */
export function ProficiencySummary() {
  const { sheet, find } = useSheet();
  const proficiencies = proficiencyGroups(sheet, find);

  return (
    <>
      <SectionTitle>{t("Maîtrises et langues")}</SectionTitle>
      {proficiencies.length === 0 && (
        <p className="text-sm text-muted">{t("Aucune pour l'instant.")}</p>
      )}
      <dl className="text-sm">
        {proficiencies.map((group) => (
          <div key={group.label} className="flex gap-2 py-0.5">
            <dt className="w-24 shrink-0 text-muted">{group.label}</dt>
            <dd>{group.values.join(", ")}</dd>
          </div>
        ))}
      </dl>
    </>
  );
}

/** Onglet des capacités : traits, aptitudes, maîtrises et octrois divers. */
export function FeaturesTab() {
  const { sheet } = useSheet();

  return (
    <div>
      <ProficiencySummary />

      <SectionTitle>{t("Capacités et traits")}</SectionTitle>
      {sheet.features.length === 0 && (
        <p className="text-sm text-muted">
          {t("Les capacités apparaîtront ici une fois la race et la classe choisies.")}
        </p>
      )}
      <ul className="text-sm">
        {mergeChosenOptions(sheet.features).map((feature) => (
          <li key={feature.id} className="border-b border-line py-1 last:border-b-0">
            <FeatureLine feature={feature} />
          </li>
        ))}
      </ul>
    </div>
  );
}
