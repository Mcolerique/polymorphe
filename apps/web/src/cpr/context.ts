/**
 * Contexte de la fiche Cyberpunk RED : personnage, fiche calculée, actions et
 * contenu, accessibles à tous ses composants.
 */
import { createContext, useContext } from "react";
import type { ContentPack } from "@polymorphe/core";
import type { CprAction, CprCharacter, CprContentEntry, CprDerived } from "@polymorphe/cpr";
import type { CharacterEditor } from "../sheet/useCharacterEditor.ts";

export type CprSheetContextValue = CharacterEditor<CprCharacter, CprDerived, CprAction> & {
  content: ContentPack<CprContentEntry>;
  /** Le contenu à sa révision courante, pour les listes de sélection. */
  entries: readonly CprContentEntry[];
  /** Retrouve une entrée par son identifiant, à sa révision la plus récente. */
  find(id: string): CprContentEntry | undefined;
  /** Saisie libre (création, corrections) ou progression payée en PAM (partie). */
  mode: "creation" | "play";
  /**
   * Points de CARAC et de compétences à répartir à la création. Absents, ce
   * sont ceux de la « Formule complète » (62 et 86) ; l'assistant de création
   * permet au MJ d'en fixer d'autres.
   */
  budgets?: { stats: number; skills: number };
};

export const CprSheetContext = createContext<CprSheetContextValue | null>(null);

export function useCprSheet(): CprSheetContextValue {
  const value = useContext(CprSheetContext);
  if (!value) throw new Error("useCprSheet doit être utilisé à l'intérieur de la fiche");
  return value;
}
