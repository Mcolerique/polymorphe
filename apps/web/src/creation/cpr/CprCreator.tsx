/**
 * Assistant de création Cyberpunk RED (« Formule complète ») : rôle, CARAC et
 * compétences, équipement et cyberimplants, puis le personnage lui-même.
 *
 * Les étapes réutilisent les composants de la fiche en mode création : la
 * saisie est libre et le décompte des points reste visible.
 */
import { useMemo, useState } from "react";
import { createContentPack } from "@polymorphe/core";
import { cpr, CREATION, ROLE_IDS, ROLES, type CprContentEntry } from "@polymorphe/cpr";
import { loadContentFor } from "../../content.ts";
import { CprSheetContext, useCprSheet, type CprSheetContextValue } from "../../cpr/context.ts";
import { CyberwareTab } from "../../cpr/CyberwareTab.tsx";
import { InventoryTab } from "../../cpr/InventoryTab.tsx";
import { ROLE_ABILITY_NAMES, ROLE_NAMES } from "../../cpr/labels.ts";
import { NotesTab } from "../../cpr/NotesTab.tsx";
import { problemText } from "../../cpr/ProgressionTab.tsx";
import { Skills } from "../../cpr/Skills.tsx";
import { Stats } from "../../cpr/Stats.tsx";
import { CommitInput, CommitNumber, SectionTitle } from "../../ui.tsx";
import { ChoiceCard, CreationWizard, type WizardStep } from "../CreationWizard.tsx";
import { useDraftEditor } from "../useDraftEditor.ts";
import { t } from "../../translate.ts";

type Loaded = { entries: CprContentEntry[] };

/** Charge le contenu proposé à la création. */
export async function loadCprCreation(): Promise<Loaded> {
  const { current } = await loadContentFor<CprContentEntry>("cpr", []);
  return { entries: current };
}

/** Choix du rôle : un seul rôle de départ, au rang 4. */
function RoleStep() {
  const { character, dispatch } = useCprSheet();
  const current = character.roles[0]?.role;
  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
      {ROLE_IDS.map((role) => (
        <ChoiceCard
          key={role}
          title={ROLE_NAMES[role]}
          subtitle={ROLE_ABILITY_NAMES[ROLES[role]] ?? ROLES[role]}
          selected={role === current}
          onSelect={() => {
            // Le rôle choisi remplace les autres : on part d'un seul rôle.
            for (const taken of character.roles) {
              if (taken.role !== role) dispatch({ type: "removeRole", role: taken.role });
            }
            dispatch({ type: "setRole", role, rank: CREATION.roleRank });
          }}
        />
      ))}
    </div>
  );
}

/** CARAC et compétences, côte à côte, avec le décompte des points. */
/** Les points à répartir : ceux de la « Formule complète » par défaut, modifiables par le MJ. */
type Budgets = { stats: number; skills: number };

function StatsStep({
  budgets,
  onBudgets,
}: {
  budgets: Budgets;
  onBudgets(budgets: Budgets): void;
}) {
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-4 text-sm">
        <label className="flex items-center gap-2">
          {t("Points de CARAC")}
          <CommitNumber
            live
            aria-label={t("Points de CARAC à répartir")}
            className="w-16"
            min={0}
            value={budgets.stats}
            onCommit={(stats) => onBudgets({ ...budgets, stats: Math.max(stats, 0) })}
          />
        </label>
        <label className="flex items-center gap-2">
          {t("Points de compétences")}
          <CommitNumber
            live
            aria-label={t("Points de compétences à répartir")}
            className="w-16"
            min={0}
            value={budgets.skills}
            onCommit={(skills) => onBudgets({ ...budgets, skills: Math.max(skills, 0) })}
          />
        </label>
        <span className="text-xs text-neutral-500">
          {t("« Formule complète » : 62 et 86. Votre MJ peut en fixer d'autres.")}
        </span>
      </div>
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
        <Stats />
        <Skills />
      </div>
    </div>
  );
}

/** Inventaire et cyberimplants. */
function EquipmentStep() {
  return (
    <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
      <div>
        <SectionTitle>{t("Inventaire")}</SectionTitle>
        <InventoryTab />
      </div>
      <div>
        <SectionTitle>{t("Cyberimplants")}</SectionTitle>
        <CyberwareTab />
      </div>
    </div>
  );
}

/** Pseudo, puis les textes libres de la fiche. */
function IdentityStep() {
  const { character, dispatch } = useCprSheet();
  return (
    <div className="text-sm">
      <SectionTitle>{t("Pseudo")}</SectionTitle>
      <CommitInput
        aria-label={t("Pseudo")}
        placeholder={t("Le nom sous lequel la Rue le connaît")}
        className="w-full max-w-sm"
        value={character.identity.handle}
        onCommit={(value) => dispatch({ type: "setIdentity", field: "handle", value })}
      />
      <NotesTab />
    </div>
  );
}

function Creator({ entries, onCreate }: Loaded & { onCreate(data: unknown): Promise<void> }) {
  const content = useMemo(() => createContentPack(entries), [entries]);
  const byId = useMemo(() => new Map(entries.map((entry) => [entry.id, entry])), [entries]);
  const editor = useDraftEditor(cpr, content);
  const { character, sheet } = editor;
  const [budgets, setBudgets] = useState<Budgets>({
    stats: CREATION.statPoints,
    skills: CREATION.skillPoints,
  });

  const value = useMemo<CprSheetContextValue>(
    () => ({
      ...editor,
      content,
      entries,
      // Les entrées maison du personnage passent avant le contenu partagé.
      find: (id) => editor.character.homebrew.find((entry) => entry.id === id) ?? byId.get(id),
      mode: "creation",
      budgets,
    }),
    [editor, content, entries, byId, budgets],
  );

  // Les écarts aux règles de création, rangés par étape.
  const problems = sheet.creation.problems;
  /** Écart entre les points dépensés et ceux de la Formule complète. */
  const pointsNote = (spent: number, budget: number, messages: { left: string; over: string }) =>
    spent < budget
      ? [t(messages.left, [budget - spent])]
      : spent > budget
        ? [t(messages.over, [spent - budget])]
        : [];
  // Les phrases complètes restent écrites ici pour que leur traduction soit vérifiée.
  const STAT_MESSAGES = {
    left: t("Il reste {0} points de CARAC à répartir."),
    over: t("{0} points de CARAC de trop."),
  };
  const SKILL_MESSAGES = {
    left: t("Il reste {0} points de compétences à répartir."),
    over: t("{0} points de compétences de trop."),
  };
  const statNotes = [
    ...pointsNote(sheet.creation.statPoints, budgets.stats, STAT_MESSAGES),
    ...pointsNote(sheet.creation.skillPoints, budgets.skills, SKILL_MESSAGES),
    ...problems
      .filter((problem) => problem.code !== "no-role")
      .map((problem) => problemText(problem)),
  ];

  const steps: WizardStep[] = [
    {
      id: "role",
      title: t("Rôle"),
      intro: t("Le rôle du personnage dans la Rue, et sa capacité de rôle (rang 4 à la création)."),
      content: <RoleStep />,
      notes: character.roles.length === 0 ? [t("Choisissez un rôle.")] : [],
    },
    {
      id: "stats",
      title: t("CARAC et compétences"),
      intro: t(
        "Répartissez les points de CARAC (de 2 à 8 chacune) et de compétences (6 au plus, 2 au moins pour les compétences de base).",
      ),
      content: <StatsStep budgets={budgets} onBudgets={setBudgets} />,
      notes: statNotes,
    },
    {
      id: "equipment",
      title: t("Équipement"),
      intro: t("Armes, armures, équipement et cyberimplants du personnage."),
      content: <EquipmentStep />,
    },
    {
      id: "identity",
      title: t("Personnage"),
      intro: t("Pseudo, nom, description et parcours de vie."),
      content: <IdentityStep />,
      notes: character.identity.handle.trim() ? [] : [t("Donnez un pseudo au personnage.")],
    },
  ];

  return (
    <CprSheetContext.Provider value={value}>
      <CreationWizard
        systemName={t("Cyberpunk RED")}
        steps={steps}
        undo={editor.undo}
        redo={editor.redo}
        canUndo={editor.canUndo}
        canRedo={editor.canRedo}
        // Le personnage commence avec tous ses PV, calculés d'après ses CARAC finales.
        onFinish={() =>
          onCreate({ ...character, state: { ...character.state, hp: sheet.hp.max.total } })
        }
      />
    </CprSheetContext.Provider>
  );
}

/** L'assistant de création Cyberpunk RED. `loaded` vient de `loadCprCreation`. */
export function CprCreator({
  loaded,
  onCreate,
}: {
  loaded: unknown;
  onCreate(data: unknown): Promise<void>;
}) {
  const { entries } = loaded as Loaded;
  return <Creator entries={entries} onCreate={onCreate} />;
}
