/**
 * Onglet d'inventaire : monnaie, objets rangés en arbre dans leurs contenants,
 * ajout depuis le contenu et création d'objets maison.
 */
import { useState } from "react";
import { useRevalidator } from "react-router";
import { api } from "../../api.ts";
import { invalidateContent } from "../../content.ts";
import type { Dnd5eCharacter, ItemInstance } from "@polymorphe/dnd5e";
import { Button, CommitNumber, CommitTextArea, cx, SectionTitle, Select } from "../../ui.tsx";
import { ContentPicker } from "../ContentPicker.tsx";
import { useSheet } from "../context.ts";
import { HomebrewItemForm, POUNDS_TO_KG } from "../HomebrewItemForm.tsx";
import { entryName } from "../labels.ts";
import { StartingEquipmentPanel } from "../StartingEquipment.tsx";
import { ItemDetails } from "../../workshop/dnd5eDetails.tsx";
import { DND5E_ID } from "../../workshop/labels.ts";
import { t } from "../../translate.ts";

/** Monnaies, de la plus forte à la plus faible. */
const COINS: { unit: keyof Dnd5eCharacter["currency"]; label: string }[] = [
  { unit: "pp", label: "pp" },
  { unit: "gp", label: t("po") },
  { unit: "ep", label: t("pe") },
  { unit: "sp", label: t("pa") },
  { unit: "cp", label: t("pc") },
];

/** Un poids en livres, affiché en kilogrammes. */
function kg(pounds: number): string {
  return t("{0} kg", [Math.round(pounds * POUNDS_TO_KG * 10) / 10]);
}

/** Une ligne d'objet, suivie de son contenu si c'est un contenant. */
function ItemRow({
  instance,
  depth,
  childrenOf,
  onEdit,
}: {
  instance: ItemInstance;
  depth: number;
  childrenOf: Map<string, ItemInstance[]>;
  onEdit(entryId: string): void;
}) {
  const { character, sheet, dispatch, find } = useSheet();
  // Détail de l'objet (statistiques, description, notes), déplié au clic sur son nom.
  const [open, setOpen] = useState(false);
  const entry = find(instance.ref.id);
  const item = entry?.type === "item" ? entry.data : undefined;
  const homebrew = instance.ref.id.startsWith("item:homebrew-");
  const name = instance.customName || entryName(find, instance.ref.id);
  const update = (changes: Partial<Omit<ItemInstance, "instanceId" | "ref">>) =>
    dispatch({ type: "updateItem", instanceId: instance.instanceId, changes });

  // Seul ce qui se porte ou se tient en main s'équipe, et pas depuis un sac.
  const equippable =
    item &&
    !instance.containerId &&
    (item.kind !== "gear" || item.requiresAttunement || item.effects.length > 0);

  // Contenants où l'on peut ranger cet objet : pas lui-même ni ce qu'il contient.
  const descendants = new Set<string>();
  const collect = (id: string) => {
    for (const child of childrenOf.get(id) ?? []) {
      if (descendants.has(child.instanceId)) continue;
      descendants.add(child.instanceId);
      collect(child.instanceId);
    }
  };
  collect(instance.instanceId);
  const destinations = character.inventory.filter((other) => {
    if (other.instanceId === instance.instanceId || descendants.has(other.instanceId)) return false;
    const otherEntry = find(other.ref.id);
    return otherEntry?.type === "item" && Boolean(otherEntry.data.container);
  });

  const contents = childrenOf.get(instance.instanceId) ?? [];
  const load = sheet.inventory.containers[instance.instanceId];
  const overloaded = load?.capacity !== undefined && load.contents > load.capacity;

  return (
    <>
      <li
        className="flex flex-wrap items-center gap-2 border-b border-neutral-100 py-1"
        style={{ paddingLeft: `${depth * 1.25}rem` }}
      >
        {/* Le nom passe à la ligne plutôt que d'être tronqué quand la ligne est chargée. */}
        <span className="min-w-40 flex-1">
          {depth > 0 && <span className="text-neutral-400">↳ </span>}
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
          {instance.notes && !open && (
            <span className="ml-1 text-xs text-neutral-400" title={instance.notes}>
              ✎
            </span>
          )}
          {homebrew && (
            <span className="ml-1 rounded bg-neutral-100 px-1 text-xs text-neutral-600">
              {t("maison")}
            </span>
          )}
          {load && (
            <span className={cx("ml-2 text-xs", overloaded ? "text-red-700" : "text-neutral-500")}>
              {t("contenu")} {kg(load.contents)}
              {load.capacity !== undefined && ` / ${kg(load.capacity)}`}
              {item?.container?.weightlessContents && t(" (sans poids)")}
              {item?.container?.external && t(" · non porté")}
            </span>
          )}
        </span>
        {equippable && (
          <label className="flex items-center gap-1 text-xs">
            <input
              type="checkbox"
              checked={instance.equipped}
              onChange={(event) => update({ equipped: event.target.checked })}
            />
            {t("équipé")}
          </label>
        )}
        {item?.requiresAttunement && (
          <label className="flex items-center gap-1 text-xs">
            <input
              type="checkbox"
              checked={instance.attuned}
              onChange={(event) => update({ attuned: event.target.checked })}
            />
            {t("harmonisé")}
          </label>
        )}
        {(destinations.length > 0 || instance.containerId) && (
          <Select
            aria-label={t("Ranger : {0}", [name])}
            className="max-w-40 py-0.5 text-xs"
            value={instance.containerId ?? ""}
            onChange={(containerId) => update({ containerId })}
            options={[
              { value: "", label: t("Sur soi") },
              ...destinations.map((destination) => ({
                value: destination.instanceId,
                label: t("Dans : {0}", [
                  destination.customName || entryName(find, destination.ref.id),
                ]),
              })),
            ]}
          />
        )}
        <CommitNumber
          aria-label={t("Quantité : {0}", [name])}
          className="w-14 py-0.5"
          min={0}
          value={instance.quantity}
          onCommit={(quantity) => update({ quantity })}
        />
        {homebrew && (
          <Button variant="ghost" onClick={() => onEdit(instance.ref.id)}>
            {t("Modifier")}
          </Button>
        )}
        {homebrew && <PublishButton entryId={instance.ref.id} />}
        <Button
          variant="ghost"
          onClick={() => dispatch({ type: "removeItem", instanceId: instance.instanceId })}
        >
          {t("Retirer")}
        </Button>
      </li>
      {open && (
        <li
          className="border-b border-neutral-100 bg-neutral-50 px-3 py-2"
          style={{ marginLeft: `${depth * 1.25 + 1}rem` }}
        >
          {item ? (
            <ItemDetails data={item} />
          ) : (
            <p className="text-sm text-neutral-500">{t("Cet objet n'est plus dans le contenu.")}</p>
          )}
          <p className="mt-3 text-xs font-medium text-neutral-500">
            {t("Notes sur cet exemplaire")}
          </p>
          <CommitTextArea
            aria-label={t("Notes : {0}", [name])}
            rows={2}
            placeholder={t("Gravure, provenance, charges restantes…")}
            value={instance.notes ?? ""}
            onCommit={(notes) => update({ notes })}
          />
        </li>
      )}
      {contents.map((child) => (
        <ItemRow
          key={child.instanceId}
          instance={child}
          depth={depth + 1}
          childrenOf={childrenOf}
          onEdit={onEdit}
        />
      ))}
    </>
  );
}

/**
 * Publie un objet maison dans le workshop. L'entrée créée remplace la copie
 * maison dans la fiche, et devient utilisable par les autres joueurs.
 */
function PublishButton({ entryId }: { entryId: string }) {
  const { character, dispatch } = useSheet();
  const revalidator = useRevalidator();
  const [state, setState] = useState<"idle" | "busy" | "failed">("idle");
  const entry = character.homebrew.find((candidate) => candidate.id === entryId);
  if (!entry) return null;

  const publish = async () => {
    const confirmed = window.confirm(
      t("Publier « {0} » dans le workshop ? Tous les joueurs pourront l'utiliser.", [
        entry.name.fr ?? entry.name.en,
      ]),
    );
    if (!confirmed) return;
    setState("busy");
    try {
      const created = await api.workshop.create(DND5E_ID, {
        type: "item",
        name: entry.name,
        data: entry.data,
        tags: [],
        visibility: "published",
      });
      // La fiche recharge le contenu pour connaître la nouvelle entrée avant
      // d'y faire pointer ses exemplaires.
      invalidateContent(DND5E_ID);
      await revalidator.revalidate();
      dispatch({
        type: "replaceHomebrew",
        homebrewId: entryId,
        ref: { id: created.id, revision: created.currentRevision },
      });
    } catch {
      setState("failed");
    }
  };

  return (
    <Button variant="ghost" onClick={publish} disabled={state === "busy"}>
      {state === "failed"
        ? t("Échec, réessayer")
        : state === "busy"
          ? t("Publication…")
          : t("Publier")}
    </Button>
  );
}

/**
 * L'inventaire. `startingOpen` ouvre d'emblée l'équipement de départ (étape
 * Équipement de l'assistant de création).
 */
export function InventoryTab({ startingOpen = false }: { startingOpen?: boolean }) {
  const { character, sheet, dispatch } = useSheet();
  // `null` : formulaire fermé ; `""` : création ; sinon l'objet maison modifié.
  const [editing, setEditing] = useState<string | null>(null);

  // Rangement : les objets de premier niveau sous la clé vide.
  const ids = new Set(character.inventory.map((instance) => instance.instanceId));
  const childrenOf = new Map<string, ItemInstance[]>();
  for (const instance of character.inventory) {
    const parent =
      instance.containerId && ids.has(instance.containerId) ? instance.containerId : "";
    childrenOf.set(parent, [...(childrenOf.get(parent) ?? []), instance]);
  }
  const edited = editing ? character.homebrew.find((entry) => entry.id === editing) : undefined;

  return (
    <div>
      <SectionTitle>{t("Monnaie")}</SectionTitle>
      <div className="flex flex-wrap gap-3 text-sm">
        {COINS.map(({ unit, label }) => (
          <label key={unit} className="flex items-center gap-1">
            <CommitNumber
              aria-label={t("Pièces : {0}", [label])}
              min={0}
              value={character.currency[unit]}
              onCommit={(amount) => dispatch({ type: "setCurrency", unit, amount })}
            />
            {label}
          </label>
        ))}
      </div>

      <SectionTitle aside={t("{0} portés", [kg(sheet.inventory.carried)])}>
        {t("Objets")}
      </SectionTitle>
      {character.inventory.length === 0 && (
        <p className="text-sm text-neutral-500">
          {t("Ajoutez vos objets avec la recherche ci-dessous, ou créez-en un.")}
        </p>
      )}
      <ul className="text-sm">
        {(childrenOf.get("") ?? []).map((instance) => (
          <ItemRow
            key={instance.instanceId}
            instance={instance}
            depth={0}
            childrenOf={childrenOf}
            onEdit={setEditing}
          />
        ))}
      </ul>

      <SectionTitle>{t("Autres possessions")}</SectionTitle>
      <CommitTextArea
        aria-label={t("Autres possessions")}
        rows={3}
        placeholder={t("Une lettre de sa sœur, trois dés pipés, une clé rouillée…")}
        value={character.inventoryNotes}
        onCommit={(value) => dispatch({ type: "setInventoryNotes", value })}
      />
      <p className="mt-1 text-xs text-neutral-500">
        {t(
          "En texte libre : ce qui ne change aucune valeur de la fiche n'a pas besoin d'une entrée du workshop.",
        )}
      </p>

      <SectionTitle>{t("Ajouter un objet")}</SectionTitle>
      <StartingEquipmentPanel initiallyOpen={startingOpen} />
      <ContentPicker
        type="item"
        placeholder={t("Chercher un objet")}
        onPick={(item) =>
          dispatch({
            type: "addItem",
            instanceId: crypto.randomUUID(),
            ref: { id: item.id, revision: item.revision },
          })
        }
      />
      {editing === null ? (
        <Button className="mt-2" onClick={() => setEditing("")}>
          {t("Créer un objet absent de la liste")}
        </Button>
      ) : (
        <HomebrewItemForm
          // La clé recrée le formulaire quand on passe d'un objet à un autre.
          key={editing}
          entry={edited}
          onCancel={() => setEditing(null)}
          onSubmit={(entry) => {
            if (edited) dispatch({ type: "updateHomebrewItem", entry });
            else dispatch({ type: "addHomebrewItem", entry, instanceId: crypto.randomUUID() });
            setEditing(null);
          }}
        />
      )}
    </div>
  );
}
