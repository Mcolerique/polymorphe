/**
 * Recherche dans une liste d'entrées de contenu, et choix d'une entrée. Sans
 * recherche, tout s'affiche tant que la liste est courte.
 *
 * Les fiches Cyberpunk RED et Avatar l'emploient avec le contenu de la fiche ;
 * les éditeurs de PNJ du workshop, avec le contenu du système.
 */
import { useMemo, useState } from "react";
import type { LocalizedText } from "@polymorphe/core";
import { localize } from "../i18n.ts";
import { Button } from "../ui.tsx";
import { useLocked } from "../layout/consultation.tsx";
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

export function EntryPicker<Entry extends { id: string; name: LocalizedText }>({
  entries,
  placeholder,
  action = t("Ajouter"),
  detail,
  onPick,
}: {
  /** Les entrées proposées, déjà réduites aux types voulus. */
  entries: readonly Entry[];
  placeholder: string;
  action?: string;
  /** Précision affichée sous le nom de chaque résultat. */
  detail?: (entry: Entry) => string;
  onPick(entry: Entry): void;
}) {
  const [query, setQuery] = useState("");
  const locked = useLocked();

  const candidates = useMemo(
    () =>
      entries
        .map((entry) => ({ entry, text: normalize(`${entry.name.fr ?? ""} ${entry.name.en}`) }))
        .sort((a, b) => localize(a.entry.name).localeCompare(localize(b.entry.name), "fr")),
    [entries],
  );

  const words = normalize(query).split(/\s+/).filter(Boolean);
  const matches = candidates.filter(({ text }) => words.every((word) => text.includes(word)));
  const shown = words.length > 0 || matches.length <= MAX_RESULTS ? matches : [];

  // En consultation, rien à ajouter : la recherche disparaît.
  if (locked) return null;

  if (candidates.length === 0) {
    return (
      <p className="text-xs text-muted">
        {t("Rien de disponible pour l'instant : ce contenu se crée dans le workshop.")}
      </p>
    );
  }
  return (
    <div>
      <input
        type="search"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder={placeholder}
        aria-label={placeholder}
        className="w-full rounded-field border border-line-strong px-2 py-1 text-sm focus:border-focus focus:outline-none"
      />
      {shown.length > 0 && (
        <ul className="mt-1 max-h-64 overflow-y-auto rounded-field border border-line">
          {shown.slice(0, MAX_RESULTS).map(({ entry }) => (
            <li
              key={entry.id}
              className="flex items-center justify-between gap-2 border-b border-line px-2 py-1 text-sm last:border-b-0"
            >
              <span className="min-w-0">
                <span className="block truncate">{localize(entry.name)}</span>
                {detail && <span className="block text-xs text-muted">{detail(entry)}</span>}
              </span>
              <Button onClick={() => onPick(entry)}>{action}</Button>
            </li>
          ))}
        </ul>
      )}
      {words.length > 0 && matches.length === 0 && (
        <p className="mt-1 text-xs text-muted">{t("Rien ne correspond.")}</p>
      )}
      {shown.length > MAX_RESULTS && (
        <p className="mt-1 text-xs text-muted">{t("Précisez la recherche pour voir la suite.")}</p>
      )}
    </div>
  );
}
