/**
 * Contexte de la fiche Avatar Legends : personnage, fiche calculée, actions et
 * contenu, accessibles à tous ses composants.
 */
import { createContext, useContext } from "react";
import type { ContentPack } from "@polymorphe/core";
import type {
  AvatarAction,
  AvatarCharacter,
  AvatarContentEntry,
  AvatarDerived,
} from "@polymorphe/avatar";
import type { CharacterEditor } from "../sheet/useCharacterEditor.ts";

export type AvatarSheetContextValue = CharacterEditor<
  AvatarCharacter,
  AvatarDerived,
  AvatarAction
> & {
  content: ContentPack<AvatarContentEntry>;
  /** Le contenu à sa révision courante, pour les listes de sélection. */
  entries: readonly AvatarContentEntry[];
  /** Retrouve une entrée par son identifiant, à sa révision la plus récente. */
  find(id: string): AvatarContentEntry | undefined;
};

export const AvatarSheetContext = createContext<AvatarSheetContextValue | null>(null);

export function useAvatarSheet(): AvatarSheetContextValue {
  const value = useContext(AvatarSheetContext);
  if (!value) throw new Error("useAvatarSheet doit être utilisé à l'intérieur de la fiche");
  return value;
}
