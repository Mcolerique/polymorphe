/**
 * Équipement de départ : choix des lots proposés par la classe et
 * l'historique, puis traduction en objets à ranger dans l'inventaire.
 *
 * Les réponses tiennent dans un simple dictionnaire (`EquipmentSelection`) :
 * le lot gardé pour chaque alternative, et l'objet choisi pour chaque case
 * « un objet de telle catégorie ». Un choix laissé sans réponse n'ajoute rien :
 * la fiche guide sans bloquer.
 */
import { useMemo, useState } from "react";
import type { Ref } from "@polymorphe/core";
import {
  EQUIPMENT_CATEGORIES,
  inEquipmentCategory,
  type Dnd5eContentEntry,
  type EquipmentCategory,
  type ItemEntry,
  type StartingEquipment,
  type StartingEquipmentPick,
  type StartingItem,
} from "@polymorphe/dnd5e";
import { EQUIPMENT_CATEGORY_NAMES, localize } from "../i18n.ts";
import { Button, Select } from "../ui.tsx";
import { useSheet } from "./context.ts";
import { entryName } from "./labels.ts";
import { t } from "../translate.ts";

/** Une provenance d'équipement : la classe de départ ou l'historique. */
export type EquipmentSource = { key: string; title: string; equipment: StartingEquipment };

/** Réponses : lot choisi par alternative, objet choisi par case de catégorie. */
export type EquipmentSelection = Record<string, string>;

type Find = (id: string) => Dnd5eContentEntry | undefined;

/** Clé d'une alternative dans la sélection. */
const choiceKey = (source: string, choice: number) => `${source}/choice-${choice}`;

/**
 * Les éléments retenus d'une provenance : ses objets donnés, puis le lot
 * choisi de chaque alternative. `path` identifie l'élément dans la sélection.
 */
function activeItems(
  source: EquipmentSource,
  selection: EquipmentSelection,
): { path: string; item: StartingItem }[] {
  const given = source.equipment.items.map((item, index) => ({
    path: `${source.key}/item-${index}`,
    item,
  }));
  const chosen = source.equipment.choices.flatMap((choice, index) => {
    const option = Number(selection[choiceKey(source.key, index)] ?? -1);
    return (choice.options[option] ?? []).map((item, at) => ({
      path: `${choiceKey(source.key, index)}/${option}-${at}`,
      item,
    }));
  });
  return [...given, ...chosen];
}

/**
 * Les objets de l'équipement choisi, prêts pour l'action `addStartingEquipment`.
 * Les objets identiques sont regroupés ; `missing` compte les choix restés
 * sans réponse (alternatives et cases de catégorie).
 */
export function resolveEquipment(
  sources: readonly EquipmentSource[],
  selection: EquipmentSelection,
  find: Find,
): { pick: StartingEquipmentPick; missing: number } {
  const quantities = new Map<string, { ref: Ref; quantity: number }>();
  let missing = 0;
  const add = (id: string, quantity: number) => {
    const entry = find(id);
    // Un objet absent du contenu (pack retiré) est ignoré.
    if (!entry) return;
    const previous = quantities.get(id);
    quantities.set(id, {
      ref: { id: entry.id, revision: entry.revision },
      quantity: (previous?.quantity ?? 0) + quantity,
    });
  };
  for (const source of sources) {
    source.equipment.choices.forEach((_, index) => {
      if (selection[choiceKey(source.key, index)] === undefined) missing++;
    });
    for (const { path, item } of activeItems(source, selection)) {
      if ("item" in item) {
        add(item.item, item.quantity);
        continue;
      }
      for (let slot = 0; slot < item.quantity; slot++) {
        const picked = selection[`${path}/${slot}`];
        if (picked) add(picked, 1);
        else missing++;
      }
    }
  }
  return {
    pick: {
      items: [...quantities.values()].map((item) => ({
        instanceId: crypto.randomUUID(),
        ...item,
      })),
      gold: sources.reduce((sum, source) => sum + (source.equipment.gold ?? 0), 0),
    },
    missing,
  };
}

/** Équipement de la classe de départ et de l'historique, quand ils en ont. */
export function startingSources(
  classId: string | undefined,
  backgroundId: string | undefined,
  find: Find,
): EquipmentSource[] {
  const sources: EquipmentSource[] = [];
  const cls = classId ? find(classId) : undefined;
  if (cls?.type === "class" && cls.data.startingEquipment) {
    sources.push({
      key: "class",
      title: t("Classe : {0}", [localize(cls.name)]),
      equipment: cls.data.startingEquipment,
    });
  }
  const background = backgroundId ? find(backgroundId) : undefined;
  if (background?.type === "background" && background.data.startingEquipment) {
    sources.push({
      key: "background",
      title: t("Historique : {0}", [localize(background.name)]),
      equipment: background.data.startingEquipment,
    });
  }
  return sources;
}

/** Libellé d'un élément : « 20 × Flèche », « une arme de guerre ». */
export function startingItemLabel(item: StartingItem, find: Find): string {
  if ("item" in item) {
    return `${item.quantity > 1 ? `${item.quantity} × ` : ""}${entryName(find, item.item)}`;
  }
  const name = EQUIPMENT_CATEGORY_NAMES[item.category] ?? item.category;
  // « Arme courante au choix » : majuscule en tête quand le libellé commence la ligne.
  return item.quantity > 1
    ? `${item.quantity} × ${name}`
    : t("{0}{1} au choix", [name.charAt(0).toUpperCase(), name.slice(1)]);
}

/** Libellé d'un lot entier : « Armure de cuir, Arc long et 20 × Flèche ». */
function lotLabel(items: readonly StartingItem[], find: Find): string {
  const labels = items.map((item) => startingItemLabel(item, find));
  return labels.length > 1
    ? t("{0} et {1}", [labels.slice(0, -1).join(", "), labels.at(-1)])
    : (labels[0] ?? "");
}

/** Objets ordinaires (non magiques) de chaque catégorie, triés par nom. */
function useCategoryOptions(): (category: EquipmentCategory) => { value: string; label: string }[] {
  const { entries } = useSheet();
  const byCategory = useMemo(() => {
    const items = entries
      .filter((entry): entry is ItemEntry => entry.type === "item" && !entry.data.rarity)
      .sort((a, b) => localize(a.name).localeCompare(localize(b.name), "fr"));
    return new Map(
      EQUIPMENT_CATEGORIES.map((category) => [
        category,
        items
          .filter((item) => inEquipmentCategory(item, category))
          .map((item) => ({ value: item.id, label: localize(item.name) })),
      ]),
    );
  }, [entries]);
  return (category) => byCategory.get(category) ?? [];
}

/** Un élément retenu : son nom, ou une liste par objet à choisir dans sa catégorie. */
function ItemLine({
  path,
  item,
  selection,
  onChange,
}: {
  path: string;
  item: StartingItem;
  selection: EquipmentSelection;
  onChange(selection: EquipmentSelection): void;
}) {
  const { find } = useSheet();
  const optionsOf = useCategoryOptions();
  if ("item" in item) return <li>{startingItemLabel(item, find)}</li>;
  const name = EQUIPMENT_CATEGORY_NAMES[item.category] ?? item.category;
  return (
    <li className="flex flex-wrap items-center gap-2">
      {Array.from({ length: item.quantity }, (_, slot) => (
        <Select
          key={slot}
          aria-label={t("Choisir : {0}", [name])}
          placeholder={t("Choisir : {0}", [name])}
          value={selection[`${path}/${slot}`] ?? ""}
          onChange={(value) => onChange({ ...selection, [`${path}/${slot}`]: value })}
          options={optionsOf(item.category)}
        />
      ))}
    </li>
  );
}

/** Formulaire de l'équipement de départ, provenance par provenance. */
export function StartingEquipmentForm({
  sources,
  selection,
  onChange,
}: {
  sources: readonly EquipmentSource[];
  selection: EquipmentSelection;
  onChange(selection: EquipmentSelection): void;
}) {
  const { find } = useSheet();
  if (sources.length === 0) {
    return (
      <p className="text-sm text-neutral-500">
        {t("Ni la classe ni l'historique ne proposent d'équipement de départ.")}
      </p>
    );
  }
  return (
    <div className="flex flex-col gap-4 text-sm">
      {sources.map((source) => (
        <div key={source.key}>
          <p className="mb-1 font-medium">{source.title}</p>
          <ul className="flex flex-col gap-1">
            {source.equipment.items.map((item, index) => (
              <ItemLine
                key={index}
                path={`${source.key}/item-${index}`}
                item={item}
                selection={selection}
                onChange={onChange}
              />
            ))}
          </ul>
          {source.equipment.choices.map((choice, index) => {
            const key = choiceKey(source.key, index);
            const chosen = selection[key];
            return (
              <fieldset key={index} className="mt-2 rounded-md border border-neutral-200 p-2">
                <legend className="px-1 text-xs text-neutral-500">{t("Au choix")}</legend>
                {choice.options.map((option, at) => (
                  <div key={at}>
                    <label className="flex items-start gap-2">
                      <input
                        type="radio"
                        className="mt-1"
                        name={key}
                        checked={chosen === String(at)}
                        onChange={() => onChange({ ...selection, [key]: String(at) })}
                      />
                      <span>{lotLabel(option, find)}</span>
                    </label>
                    {/* Les objets à choisir dans une catégorie, pour le lot retenu. */}
                    {chosen === String(at) && option.some((item) => "category" in item) && (
                      <ul className="mt-1 ml-6 flex flex-col gap-1">
                        {option.map((item, position) =>
                          "category" in item ? (
                            <ItemLine
                              key={position}
                              path={`${key}/${at}-${position}`}
                              item={item}
                              selection={selection}
                              onChange={onChange}
                            />
                          ) : null,
                        )}
                      </ul>
                    )}
                  </div>
                ))}
              </fieldset>
            );
          })}
          {source.equipment.gold ? (
            <p className="mt-1">
              {source.equipment.gold} {t("po")}
            </p>
          ) : null}
        </div>
      ))}
    </div>
  );
}

/**
 * Ajout de l'équipement de départ depuis l'inventaire, pour un personnage
 * créé sans lui ou dont l'historique a été choisi après le premier niveau.
 * On coche les provenances voulues pour ne pas reprendre deux fois la même.
 */
export function StartingEquipmentPanel({ initiallyOpen = false }: { initiallyOpen?: boolean }) {
  const { character, dispatch, find } = useSheet();
  const [open, setOpen] = useState(initiallyOpen);
  const [selection, setSelection] = useState<EquipmentSelection>({});
  const [excluded, setExcluded] = useState<string[]>([]);
  const all = startingSources(character.levels[0]?.class.id, character.background?.ref.id, find);
  if (all.length === 0) return null;
  const sources = all.filter((source) => !excluded.includes(source.key));
  const { pick, missing } = resolveEquipment(sources, selection, find);

  if (!open) {
    return (
      <Button className="mt-2" onClick={() => setOpen(true)}>
        {t("Ajouter l'équipement de départ")}
      </Button>
    );
  }
  return (
    <div className="mt-2 rounded-md border border-neutral-300 p-3">
      <p className="mb-2 flex flex-wrap gap-4 text-sm">
        {all.map((source) => (
          <label key={source.key} className="flex items-center gap-1">
            <input
              type="checkbox"
              checked={!excluded.includes(source.key)}
              onChange={(event) =>
                setExcluded(
                  event.target.checked
                    ? excluded.filter((key) => key !== source.key)
                    : [...excluded, source.key],
                )
              }
            />
            {source.title}
          </label>
        ))}
      </p>
      <StartingEquipmentForm sources={sources} selection={selection} onChange={setSelection} />
      {missing > 0 && (
        <p className="mt-2 text-xs text-amber-800">
          {missing > 1
            ? t("{0} choix restent sans réponse : ils ne seront pas ajoutés.", [missing])
            : t("1 choix reste sans réponse : il ne sera pas ajouté.")}
        </p>
      )}
      <div className="mt-3 flex gap-2">
        <Button
          variant="primary"
          disabled={pick.items.length === 0 && pick.gold === 0}
          onClick={() => {
            dispatch({ type: "addStartingEquipment", equipment: pick });
            setOpen(false);
            setSelection({});
          }}
        >
          {t("Ajouter à l'inventaire")}
        </Button>
        <Button variant="ghost" onClick={() => setOpen(false)}>
          {t("Fermer")}
        </Button>
      </div>
    </div>
  );
}
