/** Libellés propres au workshop. */
import type { WorkshopSummary } from "../api.ts";

/** Système de jeu du workshop : un seul pour l'instant. */
export const SYSTEM_ID = "dnd5e";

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

/** Origine d'une entrée : contenu officiel, ou son auteur. */
export function authorLabel(
  entry: Pick<WorkshopSummary, "visibility" | "ownerName" | "mine">,
): string {
  if (entry.visibility === "system") return "Contenu officiel (SRD)";
  if (entry.mine) return "Vous";
  return entry.ownerName ?? "Auteur supprimé";
}

export const VISIBILITY_NAMES: Record<WorkshopSummary["visibility"], string> = {
  system: "Officiel",
  published: "Publié",
  private: "Privé",
};
