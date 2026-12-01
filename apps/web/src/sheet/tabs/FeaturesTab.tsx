import {
  CATEGORY_NAMES,
  DAMAGE_TYPES,
  GRANT_KINDS,
  humanize,
  LANGUAGE_NAMES,
  localize,
} from "../../i18n.ts";
import { SectionTitle } from "../../ui.tsx";
import { useSheet } from "../context.ts";
import { entryName } from "../labels.ts";
import { t } from "../../translate.ts";

/** Maîtrises d'armures, d'armes et d'outils, langues et autres octrois. */
export function ProficiencySummary() {
  const { sheet, find } = useSheet();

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
  const proficiencies = [
    { label: t("Armures"), values: named("item", sheet.proficiencies.armor) },
    { label: t("Armes"), values: named("item", sheet.proficiencies.weapons) },
    { label: t("Outils"), values: named("item", sheet.proficiencies.tools) },
    ...[...grants].map(([kind, values]) => ({
      label: GRANT_KINDS[kind] ?? humanize(kind),
      values,
    })),
  ].filter((group) => group.values.length > 0);

  return (
    <>
      <SectionTitle>{t("Maîtrises et langues")}</SectionTitle>
      {proficiencies.length === 0 && (
        <p className="text-sm text-neutral-500">{t("Aucune pour l'instant.")}</p>
      )}
      <dl className="text-sm">
        {proficiencies.map((group) => (
          <div key={group.label} className="flex gap-2 py-0.5">
            <dt className="w-24 shrink-0 text-neutral-500">{group.label}</dt>
            <dd>{[...new Set(group.values)].join(", ")}</dd>
          </div>
        ))}
      </dl>
    </>
  );
}

/** Onglet des capacités : traits, aptitudes, maîtrises et octrois divers. */
export function FeaturesTab() {
  const { sheet, find } = useSheet();

  return (
    <div>
      <ProficiencySummary />

      <SectionTitle>{t("Capacités et traits")}</SectionTitle>
      {sheet.features.length === 0 && (
        <p className="text-sm text-neutral-500">
          {t("Les capacités apparaîtront ici une fois la race et la classe choisies.")}
        </p>
      )}
      <ul className="text-sm">
        {sheet.features.map((feature) => (
          <li key={feature.id} className="border-b border-neutral-100 py-1 last:border-b-0">
            {feature.description ? (
              <details>
                <summary className="cursor-pointer">
                  {localize(feature.name)}{" "}
                  <span className="text-xs text-neutral-500">
                    {entryName(find, feature.id.split("#")[0] ?? "")}
                  </span>
                </summary>
                <p className="mt-1 pl-4 text-xs whitespace-pre-line text-neutral-600">
                  {localize(feature.description)}
                </p>
              </details>
            ) : (
              <span>
                {localize(feature.name)}{" "}
                <span className="text-xs text-neutral-500">
                  {entryName(find, feature.id.split("#")[0] ?? "")}
                </span>
              </span>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
