/**
 * Contexte de la fiche : ce dont tous ses composants ont besoin, sans le faire
 * passer de parent en enfant.
 */
import { createContext, useContext } from "react";
import type { ContentPack } from "@polymorphe/core";
import type {
  Dnd5eAction,
  Dnd5eCharacter,
  Dnd5eContentEntry,
  Dnd5eDerived,
} from "@polymorphe/dnd5e";
import type { CharacterEditor } from "./useCharacterEditor.ts";

export type SheetContextValue = CharacterEditor<Dnd5eCharacter, Dnd5eDerived, Dnd5eAction> & {
  /** Contenu pour le calcul, indexé par référence (identifiant et révision). */
  content: ContentPack<Dnd5eContentEntry>;
  /** Toutes les entrées de contenu, pour les listes de sélection. */
  entries: readonly Dnd5eContentEntry[];
  /** Retrouve une entrée par son identifiant, à sa révision courante. */
  find(id: string): Dnd5eContentEntry | undefined;
  /** Ouvre l'assistant de montée de niveau. */
  openLevelUp(): void;
};

export const SheetContext = createContext<SheetContextValue | null>(null);

/** Accès au personnage, à sa fiche calculée et aux actions. */
export function useSheet(): SheetContextValue {
  const value = useContext(SheetContext);
  if (!value) throw new Error("useSheet doit être utilisé à l'intérieur de la fiche");
  return value;
}
