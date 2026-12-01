/**
 * Onglet Notes : nom à l'état civil, description, parcours de vie et notes.
 */
import { CommitInput, CommitTextArea, SectionTitle } from "../ui.tsx";
import { Portrait } from "../sheet/Portrait.tsx";
import { useCprSheet } from "./context.ts";
import { t } from "../translate.ts";

export function NotesTab() {
  const { character, dispatch } = useCprSheet();
  const { identity } = character;
  return (
    <>
      <SectionTitle>{t("Portrait")}</SectionTitle>
      <Portrait
        size="lg"
        value={identity.portrait}
        name={identity.handle || identity.name}
        onChange={(value) => dispatch({ type: "setIdentity", field: "portrait", value })}
      />
      <SectionTitle>{t("Nom à l'état civil")}</SectionTitle>
      <CommitInput
        aria-label={t("Nom à l'état civil")}
        className="w-full"
        value={identity.name}
        onCommit={(value) => dispatch({ type: "setIdentity", field: "name", value })}
      />
      <SectionTitle>{t("Description")}</SectionTitle>
      <CommitTextArea
        aria-label={t("Description")}
        rows={3}
        placeholder={t("Tenue, coiffure, accessoire favori…")}
        value={identity.description}
        onCommit={(value) => dispatch({ type: "setIdentity", field: "description", value })}
      />
      <SectionTitle>{t("Parcours de vie")}</SectionTitle>
      <CommitTextArea
        aria-label={t("Parcours de vie")}
        rows={8}
        placeholder={t(
          "Origines culturelles, personnalité, famille, amis, ennemis, but dans la vie…",
        )}
        value={identity.lifepath}
        onCommit={(value) => dispatch({ type: "setIdentity", field: "lifepath", value })}
      />
      <SectionTitle>{t("Notes")}</SectionTitle>
      <CommitTextArea
        aria-label={t("Notes")}
        value={identity.notes}
        onCommit={(value) => dispatch({ type: "setIdentity", field: "notes", value })}
      />
    </>
  );
}
