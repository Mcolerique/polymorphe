/**
 * Recherche dans le contenu Avatar Legends de la fiche, d'un ou plusieurs types, et
 * choix d'une entrée.
 */
import { useMemo } from "react";
import type { AvatarContentEntry } from "@polymorphe/avatar";
import { EntryPicker } from "../sheet/EntryPicker.tsx";
import { useAvatarSheet } from "./context.ts";

export function Picker<Type extends AvatarContentEntry["type"]>({
  types,
  ...props
}: {
  types: readonly Type[];
  placeholder: string;
  action?: string;
  /** Précision affichée sous le nom de chaque résultat. */
  detail?: (entry: Extract<AvatarContentEntry, { type: Type }>) => string;
  onPick(entry: Extract<AvatarContentEntry, { type: Type }>): void;
}) {
  const { entries } = useAvatarSheet();
  const candidates = useMemo(
    () =>
      entries.filter((entry): entry is Extract<AvatarContentEntry, { type: Type }> =>
        (types as readonly string[]).includes(entry.type),
      ),
    [entries, types],
  );
  return <EntryPicker entries={candidates} {...props} />;
}
