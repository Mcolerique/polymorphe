/**
 * Onglet Cyberimplants : les implants posés, rangés sous leur implant de
 * base, et la pose d'un nouvel implant avec sa perte d'Humanité.
 */
import { useState } from "react";
import { isHomebrewId, type EntryOf } from "@polymorphe/cpr";
import { localize } from "../i18n.ts";
import { Button, CommitNumber, CommitTextArea, cx, Select, SectionTitle } from "../ui.tsx";
import { useCprSheet } from "./context.ts";
import { CYBERWARE_CATEGORY_NAMES } from "./labels.ts";
import { HomebrewForm } from "./HomebrewForm.tsx";
import { Picker } from "./Picker.tsx";
import { PublishHomebrew } from "./PublishHomebrew.tsx";
import { CprEntryDetails } from "../workshop/cpr.tsx";
import { useLocked } from "../layout/consultation.tsx";
import { t } from "../translate.ts";

type CyberwareEntry = EntryOf<"cyberware">;

/** Perte d'Humanité proposée : la valeur fixe, avec les dés en rappel. */
function lossHint(entry: CyberwareEntry): string {
  const { fixed, dice } = entry.data.humanityLoss;
  return dice ? `${fixed} (${dice})` : String(fixed);
}

/** Formulaire de pose, une fois l'implant choisi. */
function Install({ entry, onDone }: { entry: CyberwareEntry; onDone(): void }) {
  const { character, find, dispatch } = useCprSheet();
  const [loss, setLoss] = useState(entry.data.humanityLoss.fixed);
  // Implants de base de la même catégorie, pour une option.
  const parents = character.cyberware.filter((implant) => {
    const parent = find(implant.ref.id);
    return (
      parent?.type === "cyberware" &&
      parent.data.foundation &&
      parent.data.category === entry.data.category
    );
  });
  const [parentId, setParentId] = useState(parents[0]?.instanceId ?? "");

  return (
    <div className="mt-2 rounded-card border border-line p-2 text-sm">
      <p className="font-medium">{localize(entry.name)}</p>
      <p className="text-xs text-muted">
        {CYBERWARE_CATEGORY_NAMES[entry.data.category]} {t("· perte d'Humanité")} {lossHint(entry)}
      </p>
      {entry.data.description && (
        <p className="mt-1 text-xs whitespace-pre-line text-ink-soft">
          {localize(entry.data.description)}
        </p>
      )}
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <label className="flex items-center gap-1">
          {t("Humanité perdue")}
          <CommitNumber
            aria-label={t("Humanité perdue à la pose")}
            min={0}
            value={loss}
            onCommit={(value) => setLoss(Math.max(0, value))}
          />
        </label>
        {entry.data.requiresFoundation && (
          <Select
            aria-label={t("Implant de base")}
            placeholder={t("Implant de base…")}
            value={parentId}
            onChange={setParentId}
            options={parents.map((implant) => ({
              value: implant.instanceId,
              label: localize(find(implant.ref.id)?.name ?? { en: implant.ref.id }),
            }))}
          />
        )}
        <Button
          variant="primary"
          onClick={() => {
            const placement = {
              instanceId: crypto.randomUUID(),
              humanityLoss: loss,
              ...(entry.data.requiresFoundation && parentId && { parentId }),
            };
            // Un implant créé sur la fiche s'enregistre avec sa pose.
            dispatch(
              isHomebrewId(entry.id)
                ? { type: "addHomebrew", entry, ...placement }
                : {
                    type: "installCyberware",
                    ref: { id: entry.id, revision: entry.revision },
                    ...placement,
                  },
            );
            onDone();
          }}
        >
          {t("Poser")}
        </Button>
        <Button variant="ghost" onClick={onDone}>
          {t("Annuler")}
        </Button>
      </div>
      {entry.data.requiresFoundation && parents.length === 0 && (
        <p className="mt-1 text-xs text-warn">
          {t("Cette option demande un implant de base de sa catégorie : posez-le d'abord.")}
        </p>
      )}
    </div>
  );
}

/**
 * Une ligne d'implant, avec ses options en dessous. Cliquer le nom déplie le
 * détail de l'implant (effets, description) et les notes de cette pose.
 */
function Implant({
  instanceId,
  depth = 0,
  onEdit,
}: {
  instanceId: string;
  depth?: number;
  /** Ouvre la modification d'un implant maison. */
  onEdit(entryId: string): void;
}) {
  const { character, sheet, dispatch, find } = useCprSheet();
  const [open, setOpen] = useState(false);
  const line = sheet.cyberware.find((candidate) => candidate.instanceId === instanceId);
  if (!line) return null;
  const entry = find(line.itemId);
  const children = sheet.cyberware.filter((candidate) => candidate.parentId === instanceId);
  const orphan = sheet.warnings.some(
    (warning) => warning.code === "cyberware-parent" && warning.detail === instanceId,
  );
  const crowded = line.slots && line.slots.used > line.slots.max;
  const stored = character.cyberware.find((implant) => implant.instanceId === instanceId);
  return (
    <li className={depth > 0 ? "ml-5" : undefined}>
      <div className="flex items-center gap-2 border-t border-line py-1 text-sm">
        <button
          type="button"
          aria-expanded={open}
          title={open ? t("Masquer le détail") : t("Voir le détail")}
          className="shrink-0 text-left font-medium hover:underline"
          onClick={() => setOpen(!open)}
        >
          <span aria-hidden className="mr-1 inline-block w-3 text-xs font-normal text-faint">
            {open ? "▾" : "▸"}
          </span>
          {localize(line.name)}
        </button>
        {stored?.notes && !open && (
          <span className="shrink-0 text-xs text-faint" title={stored.notes}>
            ✎
          </span>
        )}
        {isHomebrewId(line.itemId) && (
          <span className="shrink-0 rounded bg-surface-2 px-1 text-xs text-ink-soft">
            {t("maison")}
          </span>
        )}
        <span className="min-w-0 flex-1 truncate text-xs text-muted">
          {CYBERWARE_CATEGORY_NAMES[line.category]}
        </span>
        {line.slots && (
          <span
            className={cx("shrink-0 text-xs", crowded ? "text-danger" : "text-muted")}
            title={t("Emplacements d'options occupés")}
          >
            {line.slots.used}/{line.slots.max} {t("empl.")}
          </span>
        )}
        {orphan && <span className="shrink-0 text-xs text-warn">{t("sans implant de base")}</span>}
        <label className="flex shrink-0 items-center gap-1 text-xs text-muted">
          {t("PH")}
          <CommitNumber
            aria-label={t("Humanité perdue pour {0}", [localize(line.name)])}
            className="w-12 py-0"
            min={0}
            value={stored?.humanityLoss ?? 0}
            onCommit={(humanityLoss) =>
              dispatch({ type: "updateCyberware", instanceId, changes: { humanityLoss } })
            }
          />
        </label>
        {isHomebrewId(line.itemId) && (
          <>
            <Button variant="ghost" className="shrink-0" onClick={() => onEdit(line.itemId)}>
              {t("Modifier")}
            </Button>
            <PublishHomebrew entryId={line.itemId} />
          </>
        )}
        <Button
          variant="ghost"
          aria-label={t("Retirer {0}", [localize(line.name)])}
          title={children.length > 0 ? t("Retire aussi les options posées dedans") : undefined}
          onClick={() => dispatch({ type: "removeCyberware", instanceId })}
        >
          {t("Retirer")}
        </Button>
      </div>
      {open && (
        <div className="ml-4 bg-surface-2 px-3 py-2">
          {entry ? (
            <CprEntryDetails entry={entry} />
          ) : (
            <p className="text-sm text-muted">{t("Cet implant n'est plus dans le contenu.")}</p>
          )}
          <p className="mt-3 text-xs font-medium text-muted">{t("Notes sur cet implant")}</p>
          <CommitTextArea
            aria-label={t("Notes : {0}", [localize(line.name)])}
            rows={2}
            placeholder={t("Clinique, charcudoc, réglages, problèmes…")}
            value={stored?.notes ?? ""}
            onCommit={(notes) =>
              dispatch({ type: "updateCyberware", instanceId, changes: { notes } })
            }
          />
        </div>
      )}
      {children.length > 0 && (
        <ul>
          {children.map((child) => (
            <Implant
              key={child.instanceId}
              instanceId={child.instanceId}
              depth={depth + 1}
              onEdit={onEdit}
            />
          ))}
        </ul>
      )}
    </li>
  );
}

export function CyberwareTab() {
  const { sheet, character, dispatch } = useCprSheet();
  const [chosen, setChosen] = useState<CyberwareEntry>();
  const locked = useLocked();
  // `null` : formulaire fermé ; `""` : création ; sinon l'implant maison modifié.
  const [editing, setEditing] = useState<string | null>(null);
  const edited = editing ? character.homebrew.find((entry) => entry.id === editing) : undefined;
  const known = new Set(sheet.cyberware.map((line) => line.instanceId));
  // En tête, les implants qui ne sont l'option d'aucun autre implant posé.
  const roots = sheet.cyberware.filter((line) => !line.parentId || !known.has(line.parentId));
  const limit = sheet.warnings.filter((warning) => warning.code === "cyberware-limit");

  return (
    <>
      <SectionTitle>{t("Implants posés")}</SectionTitle>
      {roots.length === 0 ? (
        <p className="text-sm text-muted">
          {t("Aucun cyberimplant : de la chair, rien que de la chair.")}
        </p>
      ) : (
        <ul>
          {roots.map((line) => (
            <Implant key={line.instanceId} instanceId={line.instanceId} onEdit={setEditing} />
          ))}
        </ul>
      )}
      {editing && (
        <HomebrewForm
          key={editing}
          types={["cyberware"]}
          {...(edited && { entry: edited })}
          onCancel={() => setEditing(null)}
          onSubmit={(entry) => {
            dispatch({ type: "updateHomebrew", entry });
            setEditing(null);
          }}
        />
      )}
      {limit.map((warning) => (
        <p key={warning.detail} className="mt-1 text-xs text-warn">
          {t("Plus de 7 implants en")}{" "}
          {CYBERWARE_CATEGORY_NAMES[warning.detail as keyof typeof CYBERWARE_CATEGORY_NAMES]}.
        </p>
      ))}
      {/* En consultation, on ne pose pas d'implant. */}
      {!locked && <SectionTitle>{t("Poser un implant")}</SectionTitle>}
      {chosen ? (
        <Install key={chosen.id} entry={chosen} onDone={() => setChosen(undefined)} />
      ) : (
        <Picker
          types={["cyberware"]}
          placeholder={t("Chercher un cyberimplant")}
          action={t("Choisir")}
          detail={(entry) =>
            t("{0} · PH {1} · {2} ED", [
              CYBERWARE_CATEGORY_NAMES[entry.data.category],
              lossHint(entry),
              entry.data.price,
            ])
          }
          onPick={setChosen}
        />
      )}
      {!chosen && editing !== "" && (
        <Button className="mt-2" onClick={() => setEditing("")}>
          {t("Créer un implant absent de la liste")}
        </Button>
      )}
      {editing === "" && (
        <HomebrewForm
          types={["cyberware"]}
          onCancel={() => setEditing(null)}
          onSubmit={(entry) => {
            // L'implant créé passe à la pose : Humanité perdue, implant de base.
            setEditing(null);
            setChosen(entry as CyberwareEntry);
          }}
        />
      )}
    </>
  );
}
