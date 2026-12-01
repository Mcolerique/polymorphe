/**
 * Une capacité de la fiche calculée : son nom, sa provenance, et son détail
 * dépliable. Sans description (contenu importé), le détail résume les effets
 * et les choix de la capacité d'origine ; sans rien à montrer, la ligne ne se
 * déplie pas.
 */
import type { LocalizedText } from "@polymorphe/core";
import { localize } from "../i18n.ts";
import { useSheet } from "./context.ts";
import { sourceFeatureSummary } from "./featureSummary.ts";
import { entryName } from "./labels.ts";

export function FeatureLine({
  feature,
}: {
  feature: { id: string; name: LocalizedText; description?: LocalizedText };
}) {
  const { find } = useSheet();
  const title = (
    <>
      {localize(feature.name)}{" "}
      <span className="text-xs text-neutral-500">
        {entryName(find, feature.id.split("#")[0] ?? "")}
      </span>
    </>
  );
  const description = localize(feature.description);
  const summary = description ? [] : sourceFeatureSummary(feature.id, find);
  if (!description && summary.length === 0) return <span>{title}</span>;
  return (
    <details>
      <summary className="cursor-pointer">{title}</summary>
      <div className="mt-1 pl-4 text-xs whitespace-pre-line text-neutral-600">
        {description ||
          summary.map((line) => (
            <p key={line} className="mb-1 last:mb-0">
              {line}
            </p>
          ))}
      </div>
    </details>
  );
}
