/**
 * Fiche d'un personnage Avatar Legends.
 *
 * Disposition : bandeau (nom, livret, annulation), puis ce qui bouge en
 * séance (équilibre, fatigue, états, statuts), enfin les caractéristiques et
 * les manœuvres de base à gauche, les onglets à droite (Manœuvres,
 * Techniques, Particularité, Progression, Personnage).
 */
import { useMemo, useState } from "react";
import { Link } from "react-router";
import { createContentPack } from "@polymorphe/core";
import {
  avatar,
  collectRefs,
  type AvatarCharacter,
  type AvatarContentEntry,
} from "@polymorphe/avatar";
import type { StoredCharacter } from "../api.ts";
import { loadContentFor } from "../content.ts";
import { localize } from "../i18n.ts";
import {
  ContentUpdates,
  findUpdates,
  SaveNotices,
  SaveStatusBadge,
  useUndoShortcuts,
} from "../sheet/common.tsx";
import { Portrait } from "../sheet/Portrait.tsx";
import { useCharacterEditor } from "../sheet/useCharacterEditor.ts";
import { Button, Card, CommitInput, cx } from "../ui.tsx";
import { CharacterTab } from "./CharacterTab.tsx";
import { AvatarSheetContext, useAvatarSheet, type AvatarSheetContextValue } from "./context.ts";
import { FeatureTab } from "./FeatureTab.tsx";
import { MovesTab } from "./MovesTab.tsx";
import { ProgressionTab } from "./ProgressionTab.tsx";
import { Stats } from "./Stats.tsx";
import { TechniquesTab } from "./TechniquesTab.tsx";
import { Trackers } from "./Trackers.tsx";
import { t } from "../translate.ts";

type Loaded = {
  stored: StoredCharacter<AvatarCharacter>;
  entries: AvatarContentEntry[];
  /** Révisions anciennes ou archivées que la fiche utilise encore. */
  extra: AvatarContentEntry[];
};

/** Valide le personnage et charge le contenu dont sa fiche a besoin. */
export async function loadAvatarSheet(stored: StoredCharacter): Promise<Loaded> {
  // Le schéma complète les champs ajoutés depuis l'enregistrement du personnage.
  const data = avatar.schema.parse(stored.data);
  const { current, extra } = await loadContentFor<AvatarContentEntry>(
    stored.systemId,
    collectRefs(data),
  );
  return { stored: { ...stored, data }, entries: current, extra };
}

const TABS = [
  { id: "moves", label: t("Manœuvres"), Panel: MovesTab },
  { id: "techniques", label: t("Techniques"), Panel: TechniquesTab },
  { id: "feature", label: t("Particularité"), Panel: FeatureTab },
  { id: "progression", label: t("Progression"), Panel: ProgressionTab },
  { id: "character", label: t("Personnage"), Panel: CharacterTab },
] as const;
type TabId = (typeof TABS)[number]["id"];

/** Bandeau : nom, livret, annulation et sauvegarde. */
function Header() {
  const { character, sheet, status, dispatch, undo, redo, canUndo, canRedo } = useAvatarSheet();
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
          {sheet.playbook ? localize(sheet.playbook.name) : t("Livret à choisir")}
          {character.identity.demeanor && ` · ${character.identity.demeanor}`}
        </p>
      </div>
      <SaveStatusBadge status={status} />
      <Button onClick={undo} disabled={!canUndo} title={t("Annuler (Ctrl+Z)")}>
        {t("Annuler")}
      </Button>
      <Button onClick={redo} disabled={!canRedo} title={t("Rétablir (Ctrl+Maj+Z)")}>
        {t("Rétablir")}
      </Button>
    </header>
  );
}

/** Messages : sauvegarde bloquée, nouvelles versions, contenu introuvable. */
function Notices() {
  const { character, sheet, status, retry, find, dispatch } = useAvatarSheet();
  const updates = findUpdates(collectRefs(character), (id) => {
    const entry = find(id);
    return entry && { revision: entry.revision, name: localize(entry.name) };
  });
  const missing = sheet.warnings.filter((warning) =>
    ["missing-content", "missing-move", "bad-formula", "unknown-target"].includes(warning.code),
  );
  return (
    <>
      <SaveNotices status={status} retry={retry} />
      <ContentUpdates
        updates={updates}
        onUpdate={(update) =>
          dispatch({ type: "updateContentRef", id: update.id, revision: update.to })
        }
      />
      {missing.length > 0 && (
        <div className="rounded-lg bg-neutral-100 px-3 py-2 text-xs text-neutral-600">
          {t("Certains éléments n'ont pas pu être calculés :")}{" "}
          {missing.map((warning) => warning.detail).join(", ")}
        </div>
      )}
    </>
  );
}

function Sheet({ stored, entries, extra }: Loaded) {
  const content = useMemo(() => createContentPack([...entries, ...extra]), [entries, extra]);
  // Pour chaque identifiant, la révision la plus récente.
  const byId = useMemo(() => {
    const latest = new Map<string, AvatarContentEntry>();
    for (const entry of [...entries, ...extra]) {
      const known = latest.get(entry.id);
      if (!known || entry.revision > known.revision) latest.set(entry.id, entry);
    }
    return latest;
  }, [entries, extra]);
  const editor = useCharacterEditor(avatar, stored, content);
  // Sans livret, le personnage est à créer : on ouvre l'onglet Progression,
  // qui fait le bilan de la création.
  const [tab, setTab] = useState<TabId>(stored.data.playbook ? "moves" : "progression");

  const value = useMemo<AvatarSheetContextValue>(
    () => ({ ...editor, content, entries, find: (id) => byId.get(id) }),
    [editor, content, entries, byId],
  );
  const Panel = TABS.find((candidate) => candidate.id === tab)?.Panel ?? MovesTab;

  return (
    <AvatarSheetContext.Provider value={value}>
      <main className="mx-auto flex max-w-7xl flex-col gap-3 p-4">
        <Header />
        <Notices />
        <Trackers />
        <div className="grid grid-cols-1 items-start gap-3 lg:grid-cols-2">
          <Stats />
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
    </AvatarSheetContext.Provider>
  );
}

/** Fiche d'un personnage Avatar Legends. `loaded` vient de `loadAvatarSheet`. */
export function AvatarSheet({ loaded }: { loaded: unknown }) {
  const { stored, entries, extra } = loaded as Loaded;
  return <Sheet stored={stored} entries={entries} extra={extra} />;
}
