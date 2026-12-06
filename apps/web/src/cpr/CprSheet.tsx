/**
 * Fiche d'un personnage Cyberpunk RED.
 *
 * Disposition : bandeau (pseudo, rôles, mode, annulation), valeurs vitales,
 * puis CARAC et compétences à gauche, onglets à droite (Combat,
 * Cyberimplants, Inventaire, Progression, Notes).
 */
import { useMemo, useState } from "react";
import { Link } from "react-router";
import { createContentPack } from "@polymorphe/core";
import { collectRefs, cpr, type CprCharacter, type CprContentEntry } from "@polymorphe/cpr";
import type { StoredCharacter } from "../api.ts";
import { loadContentFor, type ContentResolver } from "../content.ts";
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
import { Editable, useLocked } from "../layout/consultation.tsx";
import { SheetLayout, type SheetTab } from "../layout/SheetLayout.tsx";
import { Button, CommitInput, cx } from "../ui.tsx";
import { CombatTab } from "./CombatTab.tsx";
import { CprSheetContext, useCprSheet, type CprSheetContextValue } from "./context.ts";
import { CyberwareTab } from "./CyberwareTab.tsx";
import { InventoryTab } from "./InventoryTab.tsx";
import { ROLE_NAMES } from "./labels.ts";
import { NotesTab } from "./NotesTab.tsx";
import { ProgressionTab } from "./ProgressionTab.tsx";
import { Skills } from "./Skills.tsx";
import { Stats } from "./Stats.tsx";
import { Vitals } from "./Vitals.tsx";
import { PrintLink } from "../print/PrintLink.tsx";
import { t } from "../translate.ts";

type Loaded = {
  stored: StoredCharacter<CprCharacter>;
  entries: CprContentEntry[];
  /** Révisions anciennes ou archivées que la fiche utilise encore. */
  extra: CprContentEntry[];
};

/** Valide le personnage et charge le contenu dont sa fiche a besoin. */
export async function loadCprSheet(
  stored: StoredCharacter,
  resolve?: ContentResolver,
): Promise<Loaded> {
  const data = cpr.schema.parse(stored.data);
  const { current, extra } = await loadContentFor<CprContentEntry>(
    stored.systemId,
    collectRefs(data),
    resolve,
  );
  return { stored: { ...stored, data }, entries: current, extra };
}

// Combat (armes, munitions, blessures), inventaire et notes se modifient en
// partie, même sur téléphone ; la progression n'a pas lieu d'y être.
const TABS: readonly SheetTab[] = [
  { id: "combat", label: t("Combat"), Panel: CombatTab, editable: true },
  { id: "cyberware", label: t("Cyberimplants"), Panel: CyberwareTab },
  { id: "inventory", label: t("Inventaire"), Panel: InventoryTab, editable: true },
  { id: "progression", label: t("Progression"), Panel: ProgressionTab, hideInConsultation: true },
  { id: "notes", label: t("Notes"), Panel: NotesTab, editable: true },
];

/** Bandeau : pseudo, rôles, mode de saisie, annulation et sauvegarde. */
function Header({ onModeChange }: { onModeChange(mode: "creation" | "play"): void }) {
  const { character, sheet, status, dispatch, undo, redo, canUndo, canRedo, mode } = useCprSheet();
  useUndoShortcuts(undo, redo);
  const locked = useLocked();
  const roles = sheet.roles.map(({ role, rank }) => `${ROLE_NAMES[role]} ${rank}`);

  return (
    <header className="flex flex-wrap items-center gap-3">
      <Link
        to="/"
        className="text-sm text-muted hover:text-ink"
        aria-label={t("Retour à la liste des personnages")}
      >
        {t("← Personnages")}
      </Link>
      <Portrait
        value={character.identity.portrait}
        name={character.identity.handle || character.identity.name}
        onChange={(value) => dispatch({ type: "setIdentity", field: "portrait", value })}
      />
      {/* Largeur minimale : sur un écran étroit, les boutons passent à la ligne. */}
      <div className="min-w-48 flex-1">
        <CommitInput
          aria-label={t("Pseudo")}
          placeholder={t("Pseudo")}
          className="w-full max-w-sm border-transparent bg-transparent pm-display text-2xl font-bold hover:border-line-strong"
          value={character.identity.handle}
          onCommit={(value) => dispatch({ type: "setIdentity", field: "handle", value })}
        />
        <p className="px-2 text-sm text-muted">
          {roles.length > 0 ? roles.join(" · ") : t("Edgerunner sans rôle")}
          {character.identity.name && ` · ${character.identity.name}`}
        </p>
      </div>
      <SaveStatusBadge status={status} />
      <PrintLink />
      {/* En consultation, le mode de saisie n'a pas d'objet. */}
      <div
        hidden={locked}
        role="radiogroup"
        aria-label={t("Mode de saisie")}
        className="flex rounded-control border border-line-strong text-sm"
      >
        {(
          [
            [
              "creation",
              t("Édition libre"),
              t("Saisie libre des CARAC, compétences et rôles, pour corriger la fiche"),
            ],
            ["play", t("Partie"), t("Progression payée en PAM")],
          ] as const
        ).map(([value, label, title]) => (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={mode === value}
            title={title}
            onClick={() => onModeChange(value)}
            className={cx(
              "px-2.5 py-1",
              mode === value ? "bg-accent text-on-accent" : "bg-surface hover:bg-surface-2",
            )}
          >
            {label}
          </button>
        ))}
      </div>
      {/* Annulation et nouvelle session servent en partie : ils restent en consultation. */}
      <Editable>
        <Button onClick={undo} disabled={!canUndo} title={t("Annuler (Ctrl+Z)")}>
          {t("Annuler")}
        </Button>
        <Button onClick={redo} disabled={!canRedo} title={t("Rétablir (Ctrl+Maj+Z)")}>
          {t("Rétablir")}
        </Button>
        <Button
          onClick={() => dispatch({ type: "restoreLuck" })}
          title={t("Début de session : la Chance revient au maximum")}
        >
          {t("Nouvelle session")}
        </Button>
      </Editable>
    </header>
  );
}

/** Messages : sauvegarde bloquée, nouvelles versions, contenu introuvable. */
function Notices() {
  const { character, sheet, status, retry, find, dispatch } = useCprSheet();
  const updates = findUpdates(collectRefs(character), (id) => {
    const entry = find(id);
    return entry && { revision: entry.revision, name: localize(entry.name) };
  });
  const missing = sheet.warnings.filter(
    (warning) => warning.code === "missing-content" || warning.code === "bad-formula",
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
        <div className="rounded-card bg-surface-2 px-3 py-2 text-xs text-ink-soft">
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
    const latest = new Map<string, CprContentEntry>();
    for (const entry of [...entries, ...extra]) {
      const known = latest.get(entry.id);
      if (!known || entry.revision > known.revision) latest.set(entry.id, entry);
    }
    return latest;
  }, [entries, extra]);
  const editor = useCharacterEditor(cpr, stored, content);
  // La création se fait dans l'assistant : la fiche s'ouvre en partie, et
  // l'édition libre reste disponible pour les corrections.
  const [mode, setMode] = useState<"creation" | "play">("play");
  const [tab, setTab] = useState(stored.data.roles.length === 0 ? "progression" : "combat");

  const value = useMemo<CprSheetContextValue>(
    () => ({
      ...editor,
      content,
      entries,
      // Les entrées maison du personnage passent avant le contenu partagé.
      find: (id) => editor.character.homebrew.find((entry) => entry.id === id) ?? byId.get(id),
      mode,
    }),
    [editor, content, entries, byId, mode],
  );

  return (
    <CprSheetContext.Provider value={value}>
      <SheetLayout
        header={<Header onModeChange={setMode} />}
        notices={<Notices />}
        vitals={<Vitals />}
        aside={
          <div className="flex flex-col gap-3">
            <Stats />
            <Skills />
          </div>
        }
        asideLabel={t("CARAC et compétences")}
        tabs={TABS}
        tab={tab}
        onTabChange={setTab}
      />
    </CprSheetContext.Provider>
  );
}

/** Fiche d'un personnage Cyberpunk RED. `loaded` vient de `loadCprSheet`. */
export function CprSheet({ loaded }: { loaded: unknown }) {
  const { stored, entries, extra } = loaded as Loaded;
  return <Sheet stored={stored} entries={entries} extra={extra} />;
}
