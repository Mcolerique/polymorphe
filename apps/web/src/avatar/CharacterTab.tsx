/**
 * Onglet Personnage : origines, entraînement, attitude, style de combat,
 * apparence, histoire et relations. Le livret propose ses attitudes, ses
 * questions d'histoire et ses relations en aide à la saisie.
 */
import { BACKGROUNDS, TRAININGS } from "@polymorphe/avatar";
import { CommitInput, CommitTextArea, SectionTitle } from "../ui.tsx";
import { Portrait } from "../sheet/Portrait.tsx";
import { useAvatarSheet } from "./context.ts";
import { BACKGROUND_NAMES, TRAINING_NAMES } from "./labels.ts";
import { t } from "../translate.ts";

/** Champs texte d'une ligne. */
const LINES = [
  { field: "look", label: t("Apparence") },
  { field: "hometown", label: t("Ville d'origine") },
  { field: "fightingStyle", label: t("Style de combat") },
] as const;

/**
 * `trainings` à faux masque l'entraînement : l'assistant de création le
 * demande déjà à l'étape des techniques.
 */
export function CharacterTab({ trainings = true }: { trainings?: boolean }) {
  const { character, find, dispatch } = useAvatarSheet();
  const entry = character.playbook ? find(character.playbook.id) : undefined;
  const playbook = entry?.type === "playbook" ? entry.data : undefined;
  const { identity } = character;

  return (
    <>
      <SectionTitle>{t("Portrait")}</SectionTitle>
      <Portrait
        size="lg"
        value={identity.portrait}
        name={identity.name}
        onChange={(value) => dispatch({ type: "setIdentity", field: "portrait", value })}
      />
      <SectionTitle>{t("Origines")}</SectionTitle>
      <div className="grid grid-cols-2 gap-x-3 text-sm sm:grid-cols-3">
        {BACKGROUNDS.map((background) => (
          <label key={background} className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={character.backgrounds.includes(background)}
              onChange={(event) =>
                dispatch({ type: "toggleBackground", background, active: event.target.checked })
              }
            />
            {BACKGROUND_NAMES[background]}
          </label>
        ))}
      </div>

      {trainings && (
        <>
          <SectionTitle>{t("Entraînement")}</SectionTitle>
          <div className="grid grid-cols-2 gap-x-3 text-sm sm:grid-cols-3">
            {TRAININGS.map((training) => (
              <label key={training} className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={character.trainings.includes(training)}
                  onChange={(event) =>
                    dispatch({ type: "toggleTraining", training, active: event.target.checked })
                  }
                />
                {TRAINING_NAMES[training]}
              </label>
            ))}
          </div>
        </>
      )}

      <SectionTitle>{t("Attitude")}</SectionTitle>
      <CommitInput
        aria-label={t("Attitude")}
        className="w-full"
        placeholder={
          playbook?.demeanors.length ? playbook.demeanors.join(", ") : t("Impatient, affable…")
        }
        value={identity.demeanor}
        onCommit={(value) => dispatch({ type: "setIdentity", field: "demeanor", value })}
      />

      {LINES.map(({ field, label }) => (
        <div key={field}>
          <SectionTitle>{label}</SectionTitle>
          <CommitInput
            aria-label={label}
            className="w-full"
            value={identity[field]}
            onCommit={(value) => dispatch({ type: "setIdentity", field, value })}
          />
        </div>
      ))}

      <SectionTitle>{t("Histoire")}</SectionTitle>
      {playbook && playbook.historyQuestions.length > 0 && (
        <ul className="mb-1 list-disc pl-5 text-xs text-neutral-600">
          {playbook.historyQuestions.map((question) => (
            <li key={question}>{question}</li>
          ))}
        </ul>
      )}
      <CommitTextArea
        aria-label={t("Histoire")}
        rows={6}
        value={identity.history}
        onCommit={(value) => dispatch({ type: "setIdentity", field: "history", value })}
      />

      <SectionTitle>{t("Relations")}</SectionTitle>
      {playbook && playbook.connections.length > 0 && (
        <ul className="mb-1 list-disc pl-5 text-xs text-neutral-600">
          {playbook.connections.map((connection) => (
            <li key={connection}>{connection}</li>
          ))}
        </ul>
      )}
      <CommitTextArea
        aria-label={t("Relations")}
        rows={3}
        value={identity.connections}
        onCommit={(value) => dispatch({ type: "setIdentity", field: "connections", value })}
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
