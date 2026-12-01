import { useMemo, useState } from "react";
import { Link } from "react-router";
import { createContentPack } from "@polymorphe/core";
import { collectRefs, dnd5e, type Dnd5eCharacter, type Dnd5eContentEntry } from "@polymorphe/dnd5e";
import type { StoredCharacter } from "../api.ts";
import { localize } from "../i18n.ts";
import { loadContentFor } from "../content.ts";
import { Button, Card, CommitInput, cx } from "../ui.tsx";
import { Abilities } from "./Abilities.tsx";
import { SheetContext, useSheet, type SheetContextValue } from "./context.ts";
import { entryName } from "./labels.ts";
import { LevelUp } from "./LevelUp.tsx";
import { Portrait } from "./Portrait.tsx";
import { ShortRest } from "./ShortRest.tsx";
import { BuildTab } from "./tabs/BuildTab.tsx";
import { CombatTab } from "./tabs/CombatTab.tsx";
import { FeaturesTab } from "./tabs/FeaturesTab.tsx";
import { InventoryTab } from "./tabs/InventoryTab.tsx";
import { NotesTab } from "./tabs/NotesTab.tsx";
import { SpellsTab } from "./tabs/SpellsTab.tsx";
import {
  ContentUpdates,
  findUpdates,
  SaveNotices,
  SaveStatusBadge,
  useUndoShortcuts,
} from "./common.tsx";
import { useCharacterEditor } from "./useCharacterEditor.ts";
import { Vitals } from "./Vitals.tsx";
import { t } from "../translate.ts";

/**
 * - `entries` : le contenu proposé, à sa révision courante ;
 * - `extra` : les révisions anciennes ou archivées que la fiche utilise encore.
 */
type Loaded = {
  stored: StoredCharacter<Dnd5eCharacter>;
  entries: Dnd5eContentEntry[];
  extra: Dnd5eContentEntry[];
};

/** Complète le personnage et charge le contenu dont sa fiche a besoin. */
export async function loadDnd5eSheet(stored: StoredCharacter): Promise<Loaded> {
  // Le schéma complète les champs ajoutés depuis l'enregistrement du personnage.
  const data = dnd5e.schema.parse(stored.data);
  const { current, extra } = await loadContentFor(stored.systemId, collectRefs(data));
  return { stored: { ...stored, data }, entries: current, extra };
}

const TABS = [
  { id: "combat", label: t("Combat"), Panel: CombatTab },
  { id: "spells", label: t("Sorts"), Panel: SpellsTab },
  { id: "inventory", label: t("Inventaire"), Panel: InventoryTab },
  { id: "features", label: t("Capacités"), Panel: FeaturesTab },
  { id: "build", label: t("Construction"), Panel: BuildTab },
  { id: "notes", label: t("Notes"), Panel: NotesTab },
] as const;
type TabId = (typeof TABS)[number]["id"];

/** Bandeau : identité, annulation, repos et état de la sauvegarde. */
function Header({ onShortRest }: { onShortRest(): void }) {
  const { character, sheet, status, dispatch, undo, redo, canUndo, canRedo, find, openLevelUp } =
    useSheet();

  // « Barde 5 · Ensorceleur 1 · Changelin · Artiste »
  const summary = [
    ...Object.entries(sheet.classLevels).map(
      ([classId, level]) => `${entryName(find, classId)} ${level}`,
    ),
    character.subrace
      ? entryName(find, character.subrace.ref.id)
      : character.race && entryName(find, character.race.ref.id),
    character.background && entryName(find, character.background.ref.id),
  ].filter(Boolean);

  useUndoShortcuts(undo, redo);

  return (
    <header className="flex flex-wrap items-center gap-3">
      <Link
        to="/"
        className="text-sm text-neutral-500 hover:text-neutral-900"
        aria-label={t("Retour à la liste des personnages")}
      >
        {t("← Personnages")}
      </Link>
      <Portrait
        value={character.identity.portrait}
        name={character.identity.name}
        onChange={(value) => dispatch({ type: "setIdentity", field: "portrait", value })}
      />
      {/* Largeur minimale : sur un écran étroit, les boutons passent à la ligne. */}
      <div className="min-w-48 flex-1">
        <CommitInput
          aria-label={t("Nom du personnage")}
          placeholder={t("Nom du personnage")}
          className="w-full max-w-sm border-transparent bg-transparent text-xl font-bold hover:border-neutral-300"
          value={character.identity.name}
          onCommit={(value) => dispatch({ type: "setIdentity", field: "name", value })}
        />
        <p className="px-2 text-sm text-neutral-500">
          {summary.length > 0 ? summary.join(" · ") : t("Personnage à construire")}
        </p>
      </div>
      <SaveStatusBadge status={status} />
      <Button onClick={undo} disabled={!canUndo} title={t("Annuler (Ctrl+Z)")}>
        {t("Annuler")}
      </Button>
      <Button onClick={redo} disabled={!canRedo} title={t("Rétablir (Ctrl+Maj+Z)")}>
        {t("Rétablir")}
      </Button>
      <Button onClick={onShortRest}>{t("Repos court")}</Button>
      <Button onClick={() => dispatch({ type: "longRest" })}>{t("Repos long")}</Button>
      <Button
        variant="primary"
        onClick={openLevelUp}
        disabled={character.levels.length >= 20}
        title={character.levels.length >= 20 ? t("Niveau maximum atteint") : undefined}
      >
        {t("Monter de niveau")}
      </Button>
    </header>
  );
}

/** Nouvelles versions des entrées de contenu utilisées par la fiche. */
function Dnd5eContentUpdates() {
  const { character, find, dispatch } = useSheet();
  const updates = findUpdates(collectRefs(character), (id) => {
    const entry = find(id);
    return entry && { revision: entry.revision, name: localize(entry.name) };
  });
  return (
    <ContentUpdates
      updates={updates}
      onUpdate={(update) =>
        dispatch({ type: "updateContentRef", id: update.id, revision: update.to })
      }
    />
  );
}

/** Messages qui demandent l'attention : conflit, choix en attente, contenu en défaut. */
function Notices({ onOpenBuild }: { onOpenBuild(): void }) {
  const { sheet, status, retry } = useSheet();
  const pending = sheet.pendingChoices.reduce(
    (sum, choice) => sum + (choice.expected - choice.chosen),
    0,
  );
  return (
    <>
      <SaveNotices status={status} retry={retry} />
      <Dnd5eContentUpdates />
      {pending > 0 && (
        <div className="flex items-center justify-between gap-3 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
          <span>
            {pending} {pending > 1 ? t("choix restent") : t("choix reste")}{" "}
            {t("à faire pour ce personnage.")}
          </span>
          <Button onClick={onOpenBuild}>{t("Voir les choix")}</Button>
        </div>
      )}
      {sheet.warnings.length > 0 && (
        <div className="rounded-lg bg-neutral-100 px-3 py-2 text-xs text-neutral-600">
          {t("Certains éléments n'ont pas pu être calculés :")}{" "}
          {sheet.warnings.map((warning) => `${warning.code} (${warning.detail})`).join(", ")}
        </div>
      )}
    </>
  );
}

function Sheet({ stored, entries, extra }: Loaded) {
  const content = useMemo(() => createContentPack([...entries, ...extra]), [entries, extra]);
  // Pour chaque identifiant, la révision la plus récente : celle que `find`
  // renvoie, et celle vers laquelle on propose de mettre à jour.
  const byId = useMemo(() => {
    const latest = new Map<string, Dnd5eContentEntry>();
    // Le contenu courant d'abord : une entrée archivée n'est connue que par `extra`.
    for (const entry of [...entries, ...extra]) {
      const known = latest.get(entry.id);
      if (!known || entry.revision > known.revision) latest.set(entry.id, entry);
    }
    return latest;
  }, [entries, extra]);
  const editor = useCharacterEditor(dnd5e, stored, content);
  // Un personnage sans niveau reste à construire : on ouvre l'onglet qui sert à ça.
  const [tab, setTab] = useState<TabId>(stored.data.levels.length === 0 ? "build" : "combat");

  const value = useMemo<SheetContextValue>(
    () => ({
      ...editor,
      content,
      entries,
      // Les objets maison du personnage passent avant le contenu partagé.
      find: (id) => editor.character.homebrew.find((entry) => entry.id === id) ?? byId.get(id),
      openLevelUp: () => setPanel("level"),
    }),
    [editor, content, entries, byId],
  );
  // Un seul panneau ouvert à la fois : repos court ou montée de niveau.
  const [panel, setPanel] = useState<"rest" | "level" | null>(null);
  const Panel = TABS.find((candidate) => candidate.id === tab)?.Panel ?? CombatTab;

  return (
    <SheetContext.Provider value={value}>
      <main className="mx-auto flex max-w-7xl flex-col gap-3 p-4">
        <Header onShortRest={() => setPanel("rest")} />
        {panel === "rest" && <ShortRest onClose={() => setPanel(null)} />}
        {/* La clé recrée l'assistant à chaque ouverture : il repart d'un brouillon vierge. */}
        {panel === "level" && (
          <LevelUp key={editor.character.levels.length} onClose={() => setPanel(null)} />
        )}
        <Notices onOpenBuild={() => setTab("build")} />
        <Vitals />
        <div className="grid grid-cols-1 items-start gap-3 lg:grid-cols-2">
          <Abilities />
          <Card>
            <div
              role="tablist"
              className="-mx-3 -mt-3 mb-3 flex flex-wrap border-b border-neutral-200 px-1"
            >
              {TABS.map(({ id, label }) => (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={tab === id}
                  onClick={() => setTab(id)}
                  className={cx(
                    "border-b-2 px-3 py-2 text-sm",
                    tab === id
                      ? "border-neutral-900 font-semibold"
                      : "border-transparent text-neutral-500 hover:text-neutral-900",
                  )}
                >
                  {label}
                </button>
              ))}
            </div>
            <div role="tabpanel">
              <Panel />
            </div>
          </Card>
        </div>
      </main>
    </SheetContext.Provider>
  );
}

/** Fiche d'un personnage D&D 5e. `loaded` vient de `loadDnd5eSheet`. */
export function Dnd5eSheet({ loaded }: { loaded: unknown }) {
  const { stored, entries, extra } = loaded as Loaded;
  // La clé recrée l'éditeur quand on passe d'un personnage à un autre.
  return <Sheet key={stored.id} stored={stored} entries={entries} extra={extra} />;
}
