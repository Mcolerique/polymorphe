/** Libellés propres au workshop. */
import type { WorkshopSummary } from "../api.ts";
import { t } from "../translate.ts";

/** Identifiant du système D&D 5e, pour les écrans qui lui sont propres. */
export const DND5E_ID = "dnd5e";

export const TYPE_NAMES: Record<string, string> = {
  item: t("Objet"),
  spell: t("Sort"),
  race: t("Race"),
  subrace: t("Sous-race"),
  class: t("Classe"),
  subclass: t("Sous-classe"),
  background: t("Historique"),
  feat: t("Don"),
  monster: t("PNJ/monstre"),
};

/**
 * Origine d'une entrée : contenu officiel, ou son auteur. `officialLabel`
 * nomme le contenu livré avec l'application, propre à chaque système.
 */
export function authorLabel(
  entry: Pick<WorkshopSummary, "visibility" | "ownerName" | "mine">,
  officialLabel = t("Contenu officiel"),
): string {
  if (entry.visibility === "system") return officialLabel;
  if (entry.mine) return t("Vous");
  return entry.ownerName ?? t("Auteur supprimé");
}

export const VISIBILITY_NAMES: Record<WorkshopSummary["visibility"], string> = {
  system: t("Officiel"),
  published: t("Publié"),
  private: t("Privé"),
};
