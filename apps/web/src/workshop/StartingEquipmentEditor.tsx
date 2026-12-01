/**
 * Éditeur de l'équipement de départ d'une classe ou d'un historique : objets
 * donnés, alternatives entre plusieurs lots, et or.
 *
 * Un élément est un objet précis, ou un objet à choisir dans une catégorie
 * (« une arme de guerre »). Les objets se cherchent par leur nom dans la liste
 * des objets ordinaires du contenu.
 */
import { useEffect, useId, useState } from "react";
import {
  EQUIPMENT_CATEGORIES,
  type EquipmentCategory,
  type StartingEquipment,
  type StartingItem,
} from "@polymorphe/dnd5e";
import { loadContent } from "../content.ts";
import { EQUIPMENT_CATEGORY_NAMES, localize } from "../i18n.ts";
import { Button, Select } from "../ui.tsx";
import { field } from "./editors.tsx";
import { DND5E_ID } from "./labels.ts";
import { t } from "../translate.ts";

/** Un objet proposable : identifiant et nom. */
export type ItemOption = { value: string; label: string };

/** Équipement vide, pour commencer la saisie. */
const EMPTY: StartingEquipment = { items: [], choices: [] };

/** Un objet précis, choisi par son nom dans une liste de suggestions. */
function ItemField({
  value,
  onChange,
  items,
}: {
  value: string;
  onChange(value: string): void;
  items: readonly ItemOption[];
}) {
  const listId = useId();
  const current = items.find((item) => item.value === value);
  return (
    <>
      <input
        list={listId}
        aria-label={t("Objet")}
        placeholder={t("Nom de l'objet")}
        className={`${field} w-56`}
        // La clé recrée le champ quand l'objet change : il affiche alors son nom.
        key={value}
        defaultValue={current?.label ?? ""}
        onChange={(event) => {
          const match = items.find((item) => item.label === event.target.value);
          if (match) onChange(match.value);
        }}
      />
      <datalist id={listId}>
        {items.map((item) => (
          <option key={item.value} value={item.label} />
        ))}
      </datalist>
    </>
  );
}

/** Un élément : objet précis ou catégorie, avec sa quantité. */
function StartingItemRow({
  item,
  onChange,
  onRemove,
  items,
}: {
  item: StartingItem;
  onChange(item: StartingItem): void;
  onRemove(): void;
  items: readonly ItemOption[];
}) {
  return (
    <li className="flex flex-wrap items-center gap-2">
      <input
        type="number"
        min={1}
        aria-label={t("Quantité")}
        className={`${field} w-16 text-right`}
        value={item.quantity}
        onChange={(event) =>
          onChange({ ...item, quantity: Math.max(Number(event.target.value) || 1, 1) })
        }
      />
      {"item" in item ? (
        <ItemField
          value={item.item}
          onChange={(id) => onChange({ ...item, item: id })}
          items={items}
        />
      ) : (
        <Select
          aria-label={t("Catégorie")}
          value={item.category}
          onChange={(category) => onChange({ ...item, category: category as EquipmentCategory })}
          options={EQUIPMENT_CATEGORIES.map((category) => ({
            value: category,
            label: t("{0} au choix", [EQUIPMENT_CATEGORY_NAMES[category]]),
          }))}
        />
      )}
      <Button
        variant="ghost"
        className="px-1 py-0 text-xs"
        aria-label={t("Retirer")}
        onClick={onRemove}
      >
        ×
      </Button>
    </li>
  );
}

/** Une liste d'éléments, avec ses boutons d'ajout. */
function ItemList({
  value,
  onChange,
  items,
}: {
  value: readonly StartingItem[];
  onChange(value: StartingItem[]): void;
  items: readonly ItemOption[];
}) {
  return (
    <div className="flex flex-col gap-1">
      <ul className="flex flex-col gap-1">
        {value.map((item, index) => (
          <StartingItemRow
            key={index}
            item={item}
            items={items}
            onChange={(next) => onChange(value.map((other, at) => (at === index ? next : other)))}
            onRemove={() => onChange(value.filter((_, at) => at !== index))}
          />
        ))}
      </ul>
      <div className="flex flex-wrap gap-2">
        <Button
          className="py-0 text-xs"
          onClick={() => onChange([...value, { item: "", quantity: 1 }])}
        >
          {t("+ objet")}
        </Button>
        <Button
          className="py-0 text-xs"
          onClick={() => onChange([...value, { category: "simple-weapon", quantity: 1 }])}
        >
          {t("+ objet au choix dans une catégorie")}
        </Button>
      </div>
    </div>
  );
}

export function StartingEquipmentEditor({
  value,
  onChange,
  items,
}: {
  value: StartingEquipment | undefined;
  onChange(value: StartingEquipment | undefined): void;
  /** Objets ordinaires du contenu. */
  items: readonly ItemOption[];
}) {
  const equipment = value ?? EMPTY;
  const set = (next: StartingEquipment) => {
    // Un équipement vide disparaît des données.
    const empty = next.items.length === 0 && next.choices.length === 0 && !next.gold;
    onChange(empty ? undefined : next);
  };
  const setChoice = (index: number, options: StartingItem[][] | null) =>
    set({
      ...equipment,
      choices:
        options === null
          ? equipment.choices.filter((_, at) => at !== index)
          : equipment.choices.map((choice, at) => (at === index ? { options } : choice)),
    });

  return (
    <div className="flex flex-col gap-2 text-sm">
      <p className="text-neutral-600">{t("Objets donnés")}</p>
      <ItemList
        value={equipment.items}
        onChange={(next) => set({ ...equipment, items: next })}
        items={items}
      />

      <p className="mt-1 text-neutral-600">{t("Alternatives")}</p>
      {equipment.choices.map((choice, index) => (
        <fieldset key={index} className="rounded-md border border-neutral-200 p-2">
          <legend className="px-1 text-xs text-neutral-500">{t("Au choix")}</legend>
          {choice.options.map((option, at) => (
            <div key={at} className="mb-2 flex gap-2">
              <span className="w-6 shrink-0 pt-1 text-neutral-500">
                {String.fromCharCode(97 + at)})
              </span>
              <div className="flex-1">
                <ItemList
                  value={option}
                  items={items}
                  onChange={(next) =>
                    setChoice(
                      index,
                      choice.options.map((other, position) => (position === at ? next : other)),
                    )
                  }
                />
              </div>
              {choice.options.length > 2 && (
                <Button
                  variant="ghost"
                  className="self-start py-0 text-xs"
                  onClick={() =>
                    setChoice(
                      index,
                      choice.options.filter((_, position) => position !== at),
                    )
                  }
                >
                  {t("Retirer ce lot")}
                </Button>
              )}
            </div>
          ))}
          <div className="flex gap-2">
            <Button
              className="py-0 text-xs"
              onClick={() => setChoice(index, [...choice.options, []])}
            >
              {t("Ajouter un lot")}
            </Button>
            <Button variant="ghost" className="py-0 text-xs" onClick={() => setChoice(index, null)}>
              {t("Retirer l'alternative")}
            </Button>
          </div>
        </fieldset>
      ))}
      <Button
        className="self-start"
        onClick={() =>
          set({ ...equipment, choices: [...equipment.choices, { options: [[], []] }] })
        }
      >
        {t("Ajouter une alternative")}
      </Button>

      <label className="mt-1 flex items-center gap-2">
        <span className="text-neutral-600">{t("Or")}</span>
        <input
          type="number"
          min={0}
          aria-label={t("Pièces d'or")}
          className={`${field} w-20 text-right`}
          value={equipment.gold ?? ""}
          placeholder="0"
          onChange={(event) => {
            const gold = Math.max(Math.trunc(Number(event.target.value) || 0), 0);
            // Sans or, le champ disparaît plutôt que de valoir 0.
            set({ items: equipment.items, choices: equipment.choices, ...(gold > 0 && { gold }) });
          }}
        />
        {t("po")}
      </label>
    </div>
  );
}

/** Ce qui manque à un équipement de départ avant l'envoi. */
export function startingEquipmentProblems(value: StartingEquipment | undefined): string[] {
  if (!value) return [];
  const lots = [value.items, ...value.choices.flatMap((choice) => choice.options)];
  const problems: string[] = [];
  if (lots.some((lot) => lot.some((item) => "item" in item && !item.item))) {
    problems.push(t("Choisissez chaque objet de l'équipement de départ dans la liste."));
  }
  if (value.choices.some((choice) => choice.options.some((option) => option.length === 0))) {
    problems.push(t("Un lot d'équipement de départ est vide."));
  }
  return problems;
}

/** Libellé lisible d'un élément, à partir des noms des objets. */
function itemText(item: StartingItem, names: ReadonlyMap<string, string>): string {
  const quantity = item.quantity > 1 ? `${item.quantity} × ` : "";
  if ("item" in item) return `${quantity}${names.get(item.item) ?? item.item}`;
  return t("{0}{1} au choix", [quantity, EQUIPMENT_CATEGORY_NAMES[item.category] ?? item.category]);
}

/** Noms des objets du contenu, chargés une fois. */
function useItemNames(): ReadonlyMap<string, string> {
  const [names, setNames] = useState<ReadonlyMap<string, string>>(new Map());
  useEffect(() => {
    let current = true;
    loadContent(DND5E_ID)
      .then((content) => {
        if (!current) return;
        setNames(
          new Map(
            content
              .filter((entry) => entry.type === "item")
              .map((entry) => [entry.id, localize(entry.name)]),
          ),
        );
      })
      .catch(() => {});
    // Une réponse arrivée après un changement de page est ignorée.
    return () => {
      current = false;
    };
  }, []);
  return names;
}

/** Résumé de l'équipement de départ, pour la page d'une classe ou d'un historique. */
export function StartingEquipmentSummary({ value }: { value: StartingEquipment | undefined }) {
  const names = useItemNames();
  if (!value) return null;
  return (
    <div className="mt-2 text-sm">
      <p className="font-medium">{t("Équipement de départ")}</p>
      <ul className="list-disc pl-5 text-neutral-700">
        {value.items.map((item, index) => (
          <li key={`item-${index}`}>{itemText(item, names)}</li>
        ))}
        {value.choices.map((choice, index) => (
          <li key={`choice-${index}`}>
            {choice.options
              .map(
                (option, at) =>
                  `(${String.fromCharCode(97 + at)}) ${option.map((item) => itemText(item, names)).join(", ")}`,
              )
              .join(t(" ou "))}
          </li>
        ))}
        {value.gold ? (
          <li>
            {value.gold} {t("po")}
          </li>
        ) : null}
      </ul>
    </div>
  );
}
