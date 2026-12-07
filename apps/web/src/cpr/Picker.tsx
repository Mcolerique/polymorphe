/**
 * Recherche dans le contenu Cyberpunk RED de la fiche, d'un ou plusieurs types, et
 * choix d'une entrée.
 */
import { useMemo } from "react";
import type { CprContentEntry } from "@polymorphe/cpr";
import { EntryPicker } from "../sheet/EntryPicker.tsx";
import { useCprSheet } from "./context.ts";

export function Picker<Type extends CprContentEntry["type"]>({
  types,
  ...props
}: {
  types: readonly Type[];
  placeholder: string;
  action?: string;
  /** Précision affichée sous le nom de chaque résultat. */
  detail?: (entry: Extract<CprContentEntry, { type: Type }>) => string;
  onPick(entry: Extract<CprContentEntry, { type: Type }>): void;
}) {
  const { entries } = useCprSheet();
  const candidates = useMemo(
    () =>
      entries.filter((entry): entry is Extract<CprContentEntry, { type: Type }> =>
        (types as readonly string[]).includes(entry.type),
      ),
    [entries, types],
  );
  return <EntryPicker entries={candidates} {...props} />;
}
