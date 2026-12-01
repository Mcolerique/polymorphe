/**
 * Assistant de création Avatar Legends : livret (caractéristiques, +1 de
 * création, manœuvres et particularité), techniques de combat, puis le
 * personnage lui-même.
 */
import { useMemo } from "react";
import { createContentPack } from "@polymorphe/core";
import { avatar, STATS, TRAININGS, type AvatarContentEntry, type Stat } from "@polymorphe/avatar";
import { CharacterTab } from "../../avatar/CharacterTab.tsx";
import {
  AvatarSheetContext,
  useAvatarSheet,
  type AvatarSheetContextValue,
} from "../../avatar/context.ts";
import { FeatureTab } from "../../avatar/FeatureTab.tsx";
import { STAT_NAMES, TRAINING_NAMES } from "../../avatar/labels.ts";
import { MovesTab } from "../../avatar/MovesTab.tsx";
import { problemText } from "../../avatar/ProgressionTab.tsx";
import { TechniquesTab } from "../../avatar/TechniquesTab.tsx";
import { loadContentFor } from "../../content.ts";
import { localize } from "../../i18n.ts";
import { CommitInput, SectionTitle, Select } from "../../ui.tsx";
import { ChoiceCard, CreationWizard, PickerLayout, type WizardStep } from "../CreationWizard.tsx";
import { useDraftEditor } from "../useDraftEditor.ts";
import { t } from "../../translate.ts";

type Loaded = { entries: AvatarContentEntry[] };

/** Charge le contenu proposé à la création. */
export async function loadAvatarCreation(): Promise<Loaded> {
  const { current } = await loadContentFor<AvatarContentEntry>("avatar", []);
  return { entries: current };
}

/** Une valeur signée : +2, 0, −1. */
const signed = (value: number) => (value > 0 ? `+${value}` : value < 0 ? `−${-value}` : "0");

/** Choix du livret, de ses caractéristiques et de ses manœuvres. */
function PlaybookStep() {
  const { character, sheet, entries, find, dispatch } = useAvatarSheet();
  const playbooks = entries
    .filter((entry) => entry.type === "playbook")
    .sort((a, b) => localize(a.name).localeCompare(localize(b.name), "fr"));
  const entry = character.playbook ? find(character.playbook.id) : undefined;
  const playbook = entry?.type === "playbook" ? entry : undefined;

  if (playbooks.length === 0) {
    return (
      <p className="text-sm text-neutral-500">
        {t(
          "Aucun livret n'est disponible : ajoutez-en dans le workshop (ou importez un pack), puis revenez ici.",
        )}
      </p>
    );
  }
  return (
    <div className="flex flex-col gap-4">
      <PickerLayout
        cards={playbooks.map((candidate) => (
          <ChoiceCard
            key={candidate.id}
            title={localize(candidate.name)}
            selected={candidate.id === playbook?.id}
            onSelect={() =>
              dispatch({
                type: "setPlaybook",
                ref: { id: candidate.id, revision: candidate.revision },
              })
            }
          />
        ))}
        details={
          playbook ? (
            <div className="text-sm">
              <h3 className="font-semibold">{localize(playbook.name)}</h3>
              {playbook.data.description && (
                <p className="mb-2 whitespace-pre-line text-neutral-700">
                  {localize(playbook.data.description)}
                </p>
              )}
              <p>
                <span className="text-neutral-500">{t("Principes :")} </span>
                {localize(playbook.data.principles[0])} {t("et")}{" "}
                {localize(playbook.data.principles[1])}
              </p>
              <SectionTitle>{t("Caractéristiques")}</SectionTitle>
              <label className="mb-2 flex items-center gap-2">
                {t("+1 de création")}
                <Select
                  aria-label={t("Caractéristique augmentée à la création")}
                  placeholder={t("Choisir…")}
                  value={character.statBoost ?? ""}
                  onChange={(stat) =>
                    dispatch({ type: "setStatBoost", stat: (stat || null) as Stat | null })
                  }
                  options={STATS.map((stat) => ({ value: stat, label: STAT_NAMES[stat] }))}
                />
              </label>
              <div className="grid grid-cols-4 gap-2">
                {STATS.map((stat) => (
                  <div
                    key={stat}
                    className="flex flex-col items-center rounded-lg border border-neutral-200 py-1"
                  >
                    <span className="text-xs font-semibold text-neutral-500">
                      {STAT_NAMES[stat]}
                    </span>
                    <span className="text-xl font-semibold tabular-nums">
                      {signed(sheet.stats[stat].total)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <p className="text-sm text-neutral-500">
              {t("Choisissez un livret pour voir ce qu'il offre.")}
            </p>
          )
        }
      />
      {playbook && (
        <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
          <div>
            <MovesTab />
          </div>
          <div>
            <FeatureTab />
          </div>
        </div>
      )}
    </div>
  );
}

/** L'entraînement, puis les techniques de combat. */
function TechniquesStep() {
  const { character, dispatch } = useAvatarSheet();
  return (
    <div className="text-sm">
      <SectionTitle>{t("Entraînement")}</SectionTitle>
      <div className="grid grid-cols-2 gap-x-3 sm:grid-cols-3">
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
      <TechniquesTab />
    </div>
  );
}

/** Le nom, puis l'onglet Personnage de la fiche. */
function IdentityStep() {
  const { character, dispatch } = useAvatarSheet();
  return (
    <div className="text-sm">
      <SectionTitle>{t("Nom")}</SectionTitle>
      <CommitInput
        aria-label={t("Nom du personnage")}
        placeholder={t("Nom du personnage")}
        className="w-full max-w-sm"
        value={character.identity.name}
        onCommit={(value) => dispatch({ type: "setIdentity", field: "name", value })}
      />
      <CharacterTab trainings={false} />
    </div>
  );
}

function Creator({ entries, onCreate }: Loaded & { onCreate(data: unknown): Promise<void> }) {
  const content = useMemo(() => createContentPack(entries), [entries]);
  const byId = useMemo(() => new Map(entries.map((entry) => [entry.id, entry])), [entries]);
  const editor = useDraftEditor(avatar, content);
  const { character, sheet } = editor;

  const value = useMemo<AvatarSheetContextValue>(
    () => ({ ...editor, content, entries, find: (id) => byId.get(id) }),
    [editor, content, entries, byId],
  );

  const steps: WizardStep[] = [
    {
      id: "playbook",
      title: t("Livret"),
      intro: t(
        "Le livret donne au personnage ses caractéristiques, ses principes, ses manœuvres (deux à choisir) et sa particularité.",
      ),
      content: <PlaybookStep />,
      notes: sheet.creation.problems.map((problem) => problemText(problem)),
    },
    {
      id: "techniques",
      title: t("Techniques"),
      intro: t("L'entraînement du personnage et les techniques de combat qu'il connaît."),
      content: <TechniquesStep />,
      notes: character.trainings.length === 0 ? [t("Choisissez au moins un entraînement.")] : [],
    },
    {
      id: "identity",
      title: t("Personnage"),
      intro: t("Nom, origines, attitude, apparence, histoire et relations."),
      content: <IdentityStep />,
      notes: character.identity.name.trim() ? [] : [t("Donnez un nom au personnage.")],
    },
  ];

  return (
    <AvatarSheetContext.Provider value={value}>
      <CreationWizard
        systemName={t("Avatar Legends")}
        steps={steps}
        undo={editor.undo}
        redo={editor.redo}
        canUndo={editor.canUndo}
        canRedo={editor.canRedo}
        onFinish={() => onCreate(character)}
      />
    </AvatarSheetContext.Provider>
  );
}

/** L'assistant de création Avatar Legends. `loaded` vient de `loadAvatarCreation`. */
export function AvatarCreator({
  loaded,
  onCreate,
}: {
  loaded: unknown;
  onCreate(data: unknown): Promise<void>;
}) {
  const { entries } = loaded as Loaded;
  return <Creator entries={entries} onCreate={onCreate} />;
}
