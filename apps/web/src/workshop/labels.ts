/** Libellés propres au workshop. */
import type { WorkshopSummary } from "../api.ts";

/** Identifiant du système D&D 5e, pour les écrans qui lui sont propres. */
export const DND5E_ID = "dnd5e";

export const TYPE_NAMES: Record<string, string> = {
  item: "Objet",
  spell: "Sort",
  race: "Race",
  subrace: "Sous-race",
  class: "Classe",
  subclass: "Sous-classe",
  background: "Historique",
  feat: "Don",
  monster: "Monstre",
};

/**
 * Origine d'une entrée : contenu officiel, ou son auteur. `officialLabel`
 * nomme le contenu livré avec l'application, propre à chaque système.
 */
export function authorLabel(
  entry: Pick<WorkshopSummary, "visibility" | "ownerName" | "mine">,
  officialLabel = "Contenu officiel",
): string {
  if (entry.visibility === "system") return officialLabel;
  if (entry.mine) return "Vous";
  return entry.ownerName ?? "Auteur supprimé";
}

export const VISIBILITY_NAMES: Record<WorkshopSummary["visibility"], string> = {
  system: "Officiel",
  published: "Publié",
  private: "Privé",
};
