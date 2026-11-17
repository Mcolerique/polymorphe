import { useEffect, useMemo, useState } from "react";
import { Link, useLoaderData, type LoaderFunctionArgs } from "react-router";
import { createContentPack } from "@polymorphe/core";
import { collectRefs, dnd5e, type Dnd5eCharacter, type Dnd5eContentEntry } from "@polymorphe/dnd5e";
import { api, type StoredCharacter } from "../api.ts";
import { localize } from "../i18n.ts";
import { loadContentFor } from "../content.ts";
import { Button, Card, CommitInput, cx } from "../ui.tsx";
import { Abilities } from "./Abilities.tsx";
import { SheetContext, useSheet, type SheetContextValue } from "./context.ts";
import { entryName } from "./labels.ts";
import { LevelUp } from "./LevelUp.tsx";
import { ShortRest } from "./ShortRest.tsx";
import { BuildTab } from "./tabs/BuildTab.tsx";
import { CombatTab } from "./tabs/CombatTab.tsx";
import { FeaturesTab } from "./tabs/FeaturesTab.tsx";
import { InventoryTab } from "./tabs/InventoryTab.tsx";
import { NotesTab } from "./tabs/NotesTab.tsx";
import { SpellsTab } from "./tabs/SpellsTab.tsx";
import { useCharacterEditor, type SaveStatus } from "./useCharacterEditor.ts";
import { Vitals } from "./Vitals.tsx";

/**
 * - `entries` : le contenu proposé, à sa révision courante ;
 * - `extra` : les révisions anciennes ou archivées que la fiche utilise encore.
 */
type Loaded = {
  stored: StoredCharacter<Dnd5eCharacter>;
  entries: Dnd5eContentEntry[];
  extra: Dnd5eContentEntry[];
};

/** Charge le personnage et le contenu de son système avant d'afficher la fiche. */
export async function sheetLoader({ params }: LoaderFunctionArgs): Promise<Loaded> {
  const stored = await api.getCharacter<Dnd5eCharacter>(params.id ?? "");
  // Le schéma complète les champs ajoutés depuis l'enregistrement du personnage.
  const data = dnd5e.schema.parse(stored.data);
  const { current, extra } = await loadContentFor(stored.systemId, collectRefs(data));
  return { stored: { ...stored, data }, entries: current, extra };
}

const TABS = [
  { id: "combat", label: "Combat", Panel: CombatTab },
  { id: "spells", label: "Sorts", Panel: SpellsTab },
  { id: "inventory", label: "Inventaire", Panel: InventoryTab },
  { id: "features", label: "Capacités", Panel: FeaturesTab },
  { id: "build", label: "Construction", Panel: BuildTab },
  { id: "notes", label: "Notes", Panel: NotesTab },
] as const;
type TabId = (typeof TABS)[number]["id"];

const STATUS_LABELS: Record<SaveStatus, string> = {
  saved: "Enregistré",
  dirty: "Modifications en attente",
  saving: "Enregistrement…",
  error: "Échec de l'enregistrement, nouvel essai…",
  conflict: "Modifié ailleurs",
  unauthenticated: "Session expirée",
};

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

  // Ctrl+Z et Ctrl+Maj+Z (ou Ctrl+Y), sauf pendant la saisie dans un champ.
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

  return (
    <header className="flex flex-wrap items-center gap-3">
      <Link
        to="/"
        className="text-sm text-neutral-500 hover:text-neutral-900"
        aria-label="Retour à la liste des personnages"
      >
        ← Personnages
      </Link>
      <div className="min-w-0 flex-1">
        <CommitInput
          aria-label="Nom du personnage"
          placeholder="Nom du personnage"
          className="w-full max-w-sm border-transparent bg-transparent text-xl font-bold hover:border-neutral-300"
          value={character.identity.name}
          onCommit={(value) => dispatch({ type: "setIdentity", field: "name", value })}
        />
        <p className="px-2 text-sm text-neutral-500">
          {summary.length > 0 ? summary.join(" · ") : "Personnage à construire"}
        </p>
      </div>
      <span
        role="status"
        className={cx(
          "text-xs",
          status === "saved" && "text-neutral-400",
          (status === "dirty" || status === "saving") && "text-neutral-600",
          (status === "error" || status === "conflict" || status === "unauthenticated") &&
            "text-red-700",
        )}
      >
        {STATUS_LABELS[status]}
      </span>
      <Button onClick={undo} disabled={!canUndo} title="Annuler (Ctrl+Z)">
        Annuler
      </Button>
      <Button onClick={redo} disabled={!canRedo} title="Rétablir (Ctrl+Maj+Z)">
        Rétablir
      </Button>
      <Button onClick={onShortRest}>Repos court</Button>
      <Button onClick={() => dispatch({ type: "longRest" })}>Repos long</Button>
      <Button
        variant="primary"
        onClick={openLevelUp}
        disabled={character.levels.length >= 20}
        title={character.levels.length >= 20 ? "Niveau maximum atteint" : undefined}
      >
        Monter de niveau
      </Button>
    </header>
  );
}

/**
 * Annonce les entrées de contenu qui ont une révision plus récente que celle
 * utilisée par la fiche (un objet du workshop modifié par son auteur), et
 * permet de passer à la nouvelle version, entrée par entrée.
 */
function ContentUpdates() {
  const { character, find, dispatch } = useSheet();
  const updates = collectRefs(character).flatMap((ref) => {
    const latest = find(ref.id);
    return latest && latest.revision > ref.revision
      ? [{ id: ref.id, from: ref.revision, to: latest.revision, name: localize(latest.name) }]
      : [];
  });
  // Une même entrée peut être citée à plusieurs révisions : on n'en garde qu'une ligne.
  const unique = [...new Map(updates.map((update) => [update.id, update])).values()];
  if (unique.length === 0) return null;
  return (
    <div className="rounded-lg bg-blue-50 px-3 py-2 text-sm text-blue-900">
      <p className="mb-1">Nouvelle version disponible :</p>
      <ul>
        {unique.map((update) => (
          <li key={update.id} className="flex items-center justify-between gap-3 py-0.5">
            <span>
              {update.name}{" "}
              <span className="text-xs">
                (version {update.from} → {update.to})
              </span>
            </span>
            <Button
              onClick={() =>
                dispatch({ type: "updateContentRef", id: update.id, revision: update.to })
              }
            >
              Mettre à jour
            </Button>
          </li>
        ))}
      </ul>
    </div>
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
      {status === "conflict" && (
        <div className="flex items-center justify-between gap-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">
          <span>
            Ce personnage a été modifié dans un autre onglet. Rechargez pour repartir de la dernière
            version : vos modifications non enregistrées ici seront perdues.
          </span>
          <Button onClick={() => window.location.reload()}>Recharger</Button>
        </div>
      )}
      {status === "unauthenticated" && (
        <div className="flex items-center justify-between gap-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">
          <span>
            Votre session a expiré : les dernières modifications ne sont pas enregistrées.
            Reconnectez-vous dans un autre onglet, puis revenez ici et cliquez sur « Réessayer ».
          </span>
          <span className="flex shrink-0 gap-2">
            <a className="underline" href="/login" target="_blank" rel="noreferrer">
              Se reconnecter
            </a>
            <Button onClick={retry}>Réessayer</Button>
          </span>
        </div>
      )}
      <ContentUpdates />
      {pending > 0 && (
        <div className="flex items-center justify-between gap-3 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
          <span>
            {pending} {pending > 1 ? "choix restent" : "choix reste"} à faire pour ce personnage.
          </span>
          <Button onClick={onOpenBuild}>Voir les choix</Button>
        </div>
      )}
      {sheet.warnings.length > 0 && (
        <div className="rounded-lg bg-neutral-100 px-3 py-2 text-xs text-neutral-600">
          Certains éléments n'ont pas pu être calculés :{" "}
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
  const editor = useCharacterEditor(stored, content);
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

/** Page de la fiche d'un personnage. */
export function SheetPage() {
  const { stored, entries, extra } = useLoaderData<typeof sheetLoader>();
  // La clé recrée l'éditeur quand on passe d'un personnage à un autre.
  return <Sheet key={stored.id} stored={stored} entries={entries} extra={extra} />;
}
