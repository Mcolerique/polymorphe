/**
 * Morceaux de fiche communs à tous les systèmes : état de la sauvegarde,
 * messages de conflit ou de session expirée, raccourcis d'annulation et
 * annonce des nouvelles versions du contenu.
 */
import { useEffect } from "react";
import { Button, cx } from "../ui.tsx";
import type { SaveStatus } from "./useCharacterEditor.ts";
import { t } from "../translate.ts";

const STATUS_LABELS: Record<SaveStatus, string> = {
  saved: t("Enregistré"),
  dirty: t("Modifications en attente"),
  saving: t("Enregistrement…"),
  error: t("Échec de l'enregistrement, nouvel essai…"),
  conflict: t("Modifié ailleurs"),
  unauthenticated: t("Session expirée"),
};

/** État de la sauvegarde, dans le bandeau de la fiche. */
export function SaveStatusBadge({ status }: { status: SaveStatus }) {
  return (
    <span
      role="status"
      className={cx(
        "text-xs",
        status === "saved" && "text-faint",
        (status === "dirty" || status === "saving") && "text-ink-soft",
        (status === "error" || status === "conflict" || status === "unauthenticated") &&
          "text-danger",
      )}
    >
      {STATUS_LABELS[status]}
    </span>
  );
}

/** Ctrl+Z et Ctrl+Maj+Z (ou Ctrl+Y), sauf pendant la saisie dans un champ. */
export function useUndoShortcuts(undo: () => void, redo: () => void) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey)) return;
      const element = event.target as HTMLElement | null;
      if (element && ["INPUT", "TEXTAREA", "SELECT"].includes(element.tagName)) return;
      const key = event.key.toLowerCase();
      if (key === "z" && !event.shiftKey) undo();
      else if (key === "y" || (key === "z" && event.shiftKey)) redo();
      else return;
      event.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [undo, redo]);
}

/** Messages de sauvegarde bloquée : modifié ailleurs, ou session expirée. */
export function SaveNotices({ status, retry }: { status: SaveStatus; retry(): void }) {
  if (status === "conflict") {
    return (
      <div className="flex items-center justify-between gap-3 rounded-card bg-danger-soft px-3 py-2 text-sm text-danger">
        <span>
          {t(
            "Ce personnage a été modifié dans un autre onglet. Rechargez pour repartir de la dernière version : vos modifications non enregistrées ici seront perdues.",
          )}
        </span>
        <Button onClick={() => window.location.reload()}>{t("Recharger")}</Button>
      </div>
    );
  }
  if (status === "unauthenticated") {
    return (
      <div className="flex items-center justify-between gap-3 rounded-card bg-danger-soft px-3 py-2 text-sm text-danger">
        <span>
          {t(
            "Votre session a expiré : les dernières modifications ne sont pas enregistrées. Reconnectez-vous dans un autre onglet, puis revenez ici et cliquez sur « Réessayer ».",
          )}
        </span>
        <span className="flex shrink-0 gap-2">
          <a className="underline" href="/login" target="_blank" rel="noreferrer">
            {t("Se reconnecter")}
          </a>
          <Button onClick={retry}>{t("Réessayer")}</Button>
        </span>
      </div>
    );
  }
  return null;
}

/** Une entrée utilisée par la fiche qui a une révision plus récente. */
export type ContentUpdate = { id: string; from: number; to: number; name: string };

/**
 * Les entrées de contenu utilisées à une révision dépassée (un objet du
 * workshop modifié par son auteur), une ligne par identifiant.
 */
export function findUpdates(
  refs: readonly { id: string; revision: number }[],
  latest: (id: string) => { revision: number; name: string } | undefined,
): ContentUpdate[] {
  const updates = new Map<string, ContentUpdate>();
  for (const ref of refs) {
    const found = latest(ref.id);
    if (found && found.revision > ref.revision && !updates.has(ref.id)) {
      updates.set(ref.id, { id: ref.id, from: ref.revision, to: found.revision, name: found.name });
    }
  }
  return [...updates.values()];
}

/** Annonce les nouvelles versions et permet d'y passer, entrée par entrée. */
export function ContentUpdates({
  updates,
  onUpdate,
}: {
  updates: readonly ContentUpdate[];
  onUpdate(update: ContentUpdate): void;
}) {
  if (updates.length === 0) return null;
  return (
    <div className="rounded-card bg-info-soft px-3 py-2 text-sm text-info">
      <p className="mb-1">{t("Nouvelle version disponible :")}</p>
      <ul>
        {updates.map((update) => (
          <li key={update.id} className="flex items-center justify-between gap-3 py-0.5">
            <span>
              {update.name}{" "}
              <span className="text-xs">
                {t("(version")} {update.from} → {update.to})
              </span>
            </span>
            <Button onClick={() => onUpdate(update)}>{t("Mettre à jour")}</Button>
          </li>
        ))}
      </ul>
    </div>
  );
}
