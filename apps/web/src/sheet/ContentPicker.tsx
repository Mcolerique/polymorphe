import { useMemo, useState } from "react";
import type { Dnd5eContentEntry } from "@polymorphe/dnd5e";
import { localize } from "../i18n.ts";
import { Button } from "../ui.tsx";
import { useSheet } from "./context.ts";
import { t } from "../translate.ts";

/** Nombre de résultats affichés : au-delà, il faut préciser la recherche. */
const MAX_RESULTS = 30;

/** Retire accents et majuscules, pour une recherche tolérante. */
function normalize(text: string): string {
  return text
    .normalize("NFD")
    .replaceAll(/\p{Diacritic}/gu, "")
    .toLowerCase();
}

/**
 * Recherche dans le contenu d'un type donné et ajout d'une entrée. La
 * recherche porte sur le nom français et le nom anglais.
 */
export function ContentPicker<Type extends Dnd5eContentEntry["type"]>({
  type,
  placeholder,
  detail,
  filter,
  onPick,
}: {
  type: Type;
  placeholder: string;
  /** Précision affichée sous le nom de chaque résultat. */
  detail?: (entry: Extract<Dnd5eContentEntry, { type: Type }>) => string;
  filter?: (entry: Extract<Dnd5eContentEntry, { type: Type }>) => boolean;
  onPick(entry: Extract<Dnd5eContentEntry, { type: Type }>): void;
}) {
  const { entries } = useSheet();
  const [query, setQuery] = useState("");

  const candidates = useMemo(
    () =>
      entries
        .filter((entry): entry is Extract<Dnd5eContentEntry, { type: Type }> => entry.type === type)
        .map((entry) => ({ entry, text: normalize(`${entry.name.fr ?? ""} ${entry.name.en}`) })),
    [entries, type],
  );

  const words = normalize(query).split(/\s+/).filter(Boolean);
  const matches =
    words.length === 0
      ? []
      : candidates
          .filter(
            ({ entry, text }) =>
              words.every((word) => text.includes(word)) && (filter?.(entry) ?? true),
          )
          .slice(0, MAX_RESULTS + 1);

  return (
    <div>
      <input
        type="search"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder={placeholder}
        aria-label={placeholder}
        className="w-full rounded-md border border-neutral-300 px-2 py-1 text-sm focus:border-neutral-500 focus:outline-none"
      />
      {words.length > 0 && (
        <ul className="mt-1 max-h-64 overflow-y-auto rounded-md border border-neutral-200">
          {matches.slice(0, MAX_RESULTS).map(({ entry }) => (
            <li
              key={entry.id}
              className="flex items-center justify-between gap-2 border-b border-neutral-100 px-2 py-1 text-sm last:border-b-0"
            >
              <span className="min-w-0">
                <span className="block truncate">{localize(entry.name)}</span>
                {detail && <span className="block text-xs text-neutral-500">{detail(entry)}</span>}
              </span>
              <Button onClick={() => onPick(entry)}>{t("Ajouter")}</Button>
            </li>
          ))}
          {matches.length === 0 && (
            <li className="px-2 py-1 text-sm text-neutral-500">
              {t("Aucun résultat pour cette recherche.")}
            </li>
          )}
          {matches.length > MAX_RESULTS && (
            <li className="px-2 py-1 text-xs text-neutral-500">
              {t("Plus de")} {MAX_RESULTS} {t("résultats : précisez la recherche.")}
            </li>
          )}
        </ul>
      )}
    </div>
  );
}
