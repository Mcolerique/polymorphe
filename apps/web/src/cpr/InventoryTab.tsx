/**
 * Onglet Inventaire : armes, armures et équipement possédés, et eurodollars.
 */
import { useState } from "react";
import { isHomebrewId, type ItemInstance } from "@polymorphe/cpr";
import { localize } from "../i18n.ts";
import { Button, CommitNumber, CommitTextArea, SectionTitle } from "../ui.tsx";
import { useCprSheet } from "./context.ts";
import { HomebrewForm } from "./HomebrewForm.tsx";
import { ARMOR_LOCATIONS, SKILL_NAMES } from "./labels.ts";
import { Picker } from "./Picker.tsx";
import { PublishHomebrew } from "./PublishHomebrew.tsx";
import { CprEntryDetails } from "../workshop/cpr.tsx";
import { t } from "../translate.ts";

const KIND_NAMES = { weapon: t("Arme"), armor: t("Armure"), gear: t("Équipement") } as const;

/**
 * Une ligne de l'inventaire. Cliquer le nom déplie le détail de l'objet
 * (statistiques, description) et les notes propres à cet exemplaire.
 */
function ItemLine({ instance, onEdit }: { instance: ItemInstance; onEdit(entryId: string): void }) {
  const { find, dispatch } = useCprSheet();
  const [open, setOpen] = useState(false);
  const entry = find(instance.ref.id);
  const name =
    instance.customName ??
    (entry ? localize(entry.name) : t("{0} (introuvable)", [instance.ref.id]));
  const homebrew = isHomebrewId(instance.ref.id);
  const update = (changes: { quantity?: number; notes?: string }) =>
    dispatch({ type: "updateItem", instanceId: instance.instanceId, changes });
  return (
    <>
      <li className="flex flex-wrap items-center gap-2 border-t border-neutral-100 py-1 first:border-t-0">
        <span className="min-w-0 flex-1">
          <span className="block">
            <button
              type="button"
              aria-expanded={open}
              title={open ? t("Masquer le détail") : t("Voir le détail")}
              className="text-left hover:underline"
              onClick={() => setOpen(!open)}
            >
              <span aria-hidden className="mr-1 inline-block w-3 text-xs text-neutral-400">
                {open ? "▾" : "▸"}
              </span>
              {name}
            </button>
            {homebrew && (
              <span className="ml-1 rounded bg-neutral-100 px-1 text-xs text-neutral-600">
                {t("maison")}
              </span>
            )}
            {instance.notes && !open && (
              <span className="ml-1 text-xs text-neutral-400" title={instance.notes}>
                ✎
              </span>
            )}
          </span>
          {entry && entry.type !== "cyberware" && (
            <span className="block pl-4 text-xs text-neutral-500">
              {KIND_NAMES[entry.type]}
              {entry.type === "weapon" && ` · ${SKILL_NAMES[entry.data.skill]}`}
              {entry.type === "armor" && ` · ${ARMOR_LOCATIONS[entry.data.location]}`}
            </span>
          )}
        </span>
        <CommitNumber
          aria-label={t("Quantité de {0}", [name])}
          className="w-14 py-0"
          min={0}
          value={instance.quantity}
          onCommit={(quantity) => update({ quantity })}
        />
        {homebrew && (
          <Button variant="ghost" onClick={() => onEdit(instance.ref.id)}>
            {t("Modifier")}
          </Button>
        )}
        {homebrew && <PublishHomebrew entryId={instance.ref.id} />}
        <Button
          variant="ghost"
          aria-label={t("Retirer {0}", [name])}
          onClick={() => dispatch({ type: "removeItem", instanceId: instance.instanceId })}
        >
          {t("Retirer")}
        </Button>
      </li>
      {open && (
        <li className="ml-4 bg-neutral-50 px-3 py-2">
          {entry ? (
            <CprEntryDetails entry={entry} />
          ) : (
            <p className="text-sm text-neutral-500">{t("Cet objet n'est plus dans le contenu.")}</p>
          )}
          <p className="mt-3 text-xs font-medium text-neutral-500">
            {t("Notes sur cet exemplaire")}
          </p>
          <CommitTextArea
            aria-label={t("Notes : {0}", [name])}
            rows={2}
            placeholder={t("Modifications, provenance, munitions spéciales…")}
            value={instance.notes ?? ""}
            onCommit={(notes) => update({ notes })}
          />
        </li>
      )}
    </>
  );
}

export function InventoryTab() {
  const { character, dispatch } = useCprSheet();
  // `null` : formulaire fermé ; `""` : création ; sinon l'entrée maison modifiée.
  const [editing, setEditing] = useState<string | null>(null);
  const edited = editing ? character.homebrew.find((entry) => entry.id === editing) : undefined;
  return (
    <>
      <SectionTitle
        aside={
          <label className="flex items-center gap-1">
            {t("Eurodollars")}
            <CommitNumber
              aria-label={t("Eurodollars")}
              className="w-20 py-0"
              min={0}
              value={character.eurobucks}
              onCommit={(amount) => dispatch({ type: "setEurobucks", amount })}
            />
          </label>
        }
      >
        {t("Possessions")}
      </SectionTitle>
      {character.inventory.length === 0 ? (
        <p className="text-sm text-neutral-500">{t("Les poches sont vides.")}</p>
      ) : (
        <ul className="text-sm">
          {character.inventory.map((instance) => (
            <ItemLine key={instance.instanceId} instance={instance} onEdit={setEditing} />
          ))}
        </ul>
      )}
      <SectionTitle>{t("Autres possessions")}</SectionTitle>
      <CommitTextArea
        aria-label={t("Autres possessions")}
        rows={3}
        placeholder={t("Un briquet chromé, la photo d'un ex, une clé d'appartement à Watson…")}
        value={character.inventoryNotes}
        onCommit={(value) => dispatch({ type: "setInventoryNotes", value })}
      />
      <p className="mt-1 text-xs text-neutral-500">
        {t(
          "En texte libre : ce qui ne change aucune valeur de la fiche n'a pas besoin d'une entrée du workshop.",
        )}
      </p>

      <SectionTitle>{t("Ajouter")}</SectionTitle>
      <Picker
        types={["weapon", "armor", "gear"]}
        placeholder={t("Chercher une arme, une armure, de l'équipement")}
        detail={(entry) => t("{0} · {1} ED", [KIND_NAMES[entry.type], entry.data.price])}
        onPick={(entry) =>
          dispatch({
            type: "addItem",
            instanceId: crypto.randomUUID(),
            ref: { id: entry.id, revision: entry.revision },
          })
        }
      />
      {editing === null ? (
        <Button className="mt-2" onClick={() => setEditing("")}>
          {t("Créer un objet absent de la liste")}
        </Button>
      ) : (
        <HomebrewForm
          // La clé recrée le formulaire quand on passe d'un objet à un autre.
          key={editing}
          types={["weapon", "armor", "gear"]}
          {...(edited && { entry: edited })}
          onCancel={() => setEditing(null)}
          onSubmit={(entry) => {
            if (edited) dispatch({ type: "updateHomebrew", entry });
            else dispatch({ type: "addHomebrew", entry, instanceId: crypto.randomUUID() });
            setEditing(null);
          }}
        />
      )}
    </>
  );
}
