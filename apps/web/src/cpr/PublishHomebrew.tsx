/**
 * Publication d'une entrée maison dans le workshop. L'entrée créée remplace
 * la copie maison dans la fiche, et devient utilisable par les autres joueurs.
 */
import { useState } from "react";
import { useRevalidator } from "react-router";
import { api } from "../api.ts";
import { invalidateContent } from "../content.ts";
import { localize } from "../i18n.ts";
import { Button } from "../ui.tsx";
import { useCprSheet } from "./context.ts";
import { t } from "../translate.ts";

export function PublishHomebrew({ entryId }: { entryId: string }) {
  const { character, dispatch } = useCprSheet();
  const revalidator = useRevalidator();
  const [state, setState] = useState<"idle" | "busy" | "failed">("idle");
  const entry = character.homebrew.find((candidate) => candidate.id === entryId);
  if (!entry) return null;

  const publish = async () => {
    const confirmed = window.confirm(
      t("Publier « {0} » dans le workshop ? Tous les joueurs pourront l'utiliser.", [
        localize(entry.name),
      ]),
    );
    if (!confirmed) return;
    setState("busy");
    try {
      const created = await api.workshop.create("cpr", {
        type: entry.type,
        name: entry.name,
        data: entry.data,
        tags: [],
        visibility: "published",
      });
      // La fiche recharge le contenu pour connaître la nouvelle entrée avant
      // d'y faire pointer ses exemplaires.
      invalidateContent("cpr");
      await revalidator.revalidate();
      dispatch({
        type: "replaceHomebrew",
        homebrewId: entryId,
        ref: { id: created.id, revision: created.currentRevision },
      });
    } catch {
      setState("failed");
    }
  };

  return (
    <Button variant="ghost" onClick={publish} disabled={state === "busy"}>
      {state === "failed"
        ? t("Échec, réessayer")
        : state === "busy"
          ? t("Publication…")
          : t("Publier")}
    </Button>
  );
}
