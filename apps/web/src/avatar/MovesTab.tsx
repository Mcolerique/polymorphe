/**
 * Onglet Manœuvres : celles prises (avec leur texte), puis celles qu'on peut
 * prendre dans son livret ou dans un autre.
 */
import { useState } from "react";
import type { EntryOf } from "@polymorphe/avatar";
import { localize } from "../i18n.ts";
import { Button, SectionTitle, Select } from "../ui.tsx";
import { useAvatarSheet } from "./context.ts";
import { useLocked } from "../layout/consultation.tsx";
import { t } from "../translate.ts";

type PlaybookEntry = EntryOf<"playbook">;

/** Les manœuvres d'un livret que le personnage n'a pas encore. */
function Available({ playbook }: { playbook: PlaybookEntry }) {
  const { character, dispatch } = useAvatarSheet();
  const taken = new Set(
    character.moves.filter((move) => move.playbook.id === playbook.id).map((move) => move.moveId),
  );
  const free = playbook.data.moves.filter((move) => !taken.has(move.id));
  if (free.length === 0) {
    return (
      <p className="text-sm text-muted">{t("Toutes les manœuvres de ce livret sont prises.")}</p>
    );
  }
  return (
    <ul className="text-sm">
      {free.map((move) => (
        <li key={move.id} className="border-t border-line py-1 first:border-t-0">
          <span className="flex items-center justify-between gap-2">
            <span className="font-medium">{localize(move.name)}</span>
            <Button
              onClick={() =>
                dispatch({
                  type: "addMove",
                  playbook: { id: playbook.id, revision: playbook.revision },
                  moveId: move.id,
                })
              }
            >
              {t("Prendre")}
            </Button>
          </span>
          {move.description && (
            <span className="block text-xs whitespace-pre-line text-ink-soft">
              {localize(move.description)}
            </span>
          )}
        </li>
      ))}
    </ul>
  );
}

export function MovesTab() {
  const { character, sheet, entries, find, dispatch } = useAvatarSheet();
  const [other, setOther] = useState("");
  // En consultation, seules les manœuvres prises s'affichent.
  const locked = useLocked();
  const own = character.playbook ? find(character.playbook.id) : undefined;
  const playbooks = entries.filter((entry): entry is PlaybookEntry => entry.type === "playbook");
  const otherPlaybook = playbooks.find((entry) => entry.id === other);

  return (
    <>
      <SectionTitle>{t("Manœuvres prises")}</SectionTitle>
      {sheet.moves.length === 0 ? (
        <p className="text-sm text-muted">
          {t("Aucune manœuvre : à la création, choisissez-en deux dans votre livret.")}
        </p>
      ) : (
        <ul className="text-sm">
          {sheet.moves.map((move) => (
            <li
              key={`${move.playbookId}#${move.moveId}`}
              className="border-t border-line py-1 first:border-t-0"
            >
              <span className="flex items-center justify-between gap-2">
                <span>
                  <span className="font-medium">{localize(move.name)}</span>
                  {!move.ownPlaybook && (
                    <span className="text-xs text-muted">
                      {" "}
                      · {localize(find(move.playbookId)?.name ?? { en: move.playbookId })}
                    </span>
                  )}
                </span>
                <Button
                  variant="ghost"
                  aria-label={t("Retirer {0}", [localize(move.name)])}
                  onClick={() =>
                    dispatch({
                      type: "removeMove",
                      playbookId: move.playbookId,
                      moveId: move.moveId,
                    })
                  }
                >
                  {t("Retirer")}
                </Button>
              </span>
              {move.description && (
                <span className="block whitespace-pre-line text-ink-soft">
                  {localize(move.description)}
                </span>
              )}
            </li>
          ))}
        </ul>
      )}

      {!locked && (
        <>
          <SectionTitle>{t("Manœuvres de votre livret")}</SectionTitle>
          {own?.type === "playbook" ? (
            <Available playbook={own} />
          ) : (
            <p className="text-sm text-muted">{t("Choisissez d'abord un livret.")}</p>
          )}

          <SectionTitle>{t("Manœuvre d'un autre livret")}</SectionTitle>
          <Select
            aria-label={t("Autre livret")}
            placeholder={t("Choisir un livret…")}
            value={other}
            onChange={setOther}
            options={playbooks
              .filter((entry) => entry.id !== character.playbook?.id)
              .map((entry) => ({ value: entry.id, label: localize(entry.name) }))}
          />
          {otherPlaybook && (
            <div className="mt-2">
              <Available playbook={otherPlaybook} />
            </div>
          )}
        </>
      )}
    </>
  );
}
