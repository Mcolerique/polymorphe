import type { Dnd5eCharacter } from "@polymorphe/dnd5e";
import { CommitNumber, SectionTitle, Button } from "../../ui.tsx";
import { ContentPicker } from "../ContentPicker.tsx";
import { useSheet } from "../context.ts";
import { entryName } from "../labels.ts";

/** Monnaies, de la plus forte à la plus faible. */
const COINS: { unit: keyof Dnd5eCharacter["currency"]; label: string }[] = [
  { unit: "pp", label: "pp" },
  { unit: "gp", label: "po" },
  { unit: "ep", label: "pe" },
  { unit: "sp", label: "pa" },
  { unit: "cp", label: "pc" },
];

/** Une livre vaut un demi-kilo dans les livres français. */
const POUNDS_TO_KG = 0.5;

/** Onglet d'inventaire : monnaie, objets portés, ajout d'objets. */
export function InventoryTab() {
  const { character, dispatch, find } = useSheet();

  const totalWeight = character.inventory.reduce((sum, instance) => {
    const entry = find(instance.ref.id);
    const weight = entry?.type === "item" ? entry.data.weight : 0;
    return sum + weight * instance.quantity;
  }, 0);

  return (
    <div>
      <SectionTitle>Monnaie</SectionTitle>
      <div className="flex flex-wrap gap-3 text-sm">
        {COINS.map(({ unit, label }) => (
          <label key={unit} className="flex items-center gap-1">
            <CommitNumber
              aria-label={`Pièces : ${label}`}
              min={0}
              value={character.currency[unit]}
              onCommit={(amount) => dispatch({ type: "setCurrency", unit, amount })}
            />
            {label}
          </label>
        ))}
      </div>

      <SectionTitle aside={`${Math.round(totalWeight * POUNDS_TO_KG * 10) / 10} kg portés`}>
        Objets
      </SectionTitle>
      {character.inventory.length === 0 && (
        <p className="text-sm text-neutral-500">Ajoutez vos objets avec la recherche ci-dessous.</p>
      )}
      <ul className="text-sm">
        {character.inventory.map((instance) => {
          const entry = find(instance.ref.id);
          const item = entry?.type === "item" ? entry.data : undefined;
          const name = instance.customName || entryName(find, instance.ref.id);
          const update = (changes: { quantity?: number; equipped?: boolean; attuned?: boolean }) =>
            dispatch({ type: "updateItem", instanceId: instance.instanceId, changes });
          // Seul ce qui se porte ou se tient en main s'équipe.
          const equippable = item && (item.kind !== "gear" || item.requiresAttunement);
          return (
            <li
              key={instance.instanceId}
              className="flex items-center gap-2 border-b border-neutral-100 py-1 last:border-b-0"
            >
              <span className="min-w-0 flex-1 truncate">{name}</span>
              {equippable && (
                <label className="flex items-center gap-1 text-xs">
                  <input
                    type="checkbox"
                    checked={instance.equipped}
                    onChange={(event) => update({ equipped: event.target.checked })}
                  />
                  équipé
                </label>
              )}
              {item?.requiresAttunement && (
                <label className="flex items-center gap-1 text-xs">
                  <input
                    type="checkbox"
                    checked={instance.attuned}
                    onChange={(event) => update({ attuned: event.target.checked })}
                  />
                  harmonisé
                </label>
              )}
              <CommitNumber
                aria-label={`Quantité : ${name}`}
                className="w-14"
                min={0}
                value={instance.quantity}
                onCommit={(quantity) => update({ quantity })}
              />
              <Button
                variant="ghost"
                onClick={() => dispatch({ type: "removeItem", instanceId: instance.instanceId })}
              >
                Retirer
              </Button>
            </li>
          );
        })}
      </ul>

      <SectionTitle>Ajouter un objet</SectionTitle>
      <ContentPicker
        type="item"
        placeholder="Chercher un objet"
        onPick={(item) =>
          dispatch({
            type: "addItem",
            instanceId: crypto.randomUUID(),
            ref: { id: item.id, revision: item.revision },
          })
        }
      />
    </div>
  );
}
