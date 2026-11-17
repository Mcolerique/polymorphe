/**
 * Onglet Inventaire : armes, armures et équipement possédés, et eurodollars.
 */
import { useState } from "react";
import { isHomebrewId } from "@polymorphe/cpr";
import { localize } from "../i18n.ts";
import { Button, CommitNumber, SectionTitle } from "../ui.tsx";
import { useCprSheet } from "./context.ts";
import { HomebrewForm } from "./HomebrewForm.tsx";
import { ARMOR_LOCATIONS, SKILL_NAMES } from "./labels.ts";
import { Picker } from "./Picker.tsx";
import { PublishHomebrew } from "./PublishHomebrew.tsx";

const KIND_NAMES = { weapon: "Arme", armor: "Armure", gear: "Équipement" } as const;

export function InventoryTab() {
  const { character, find, dispatch } = useCprSheet();
  // `null` : formulaire fermé ; `""` : création ; sinon l'entrée maison modifiée.
  const [editing, setEditing] = useState<string | null>(null);
  const edited = editing ? character.homebrew.find((entry) => entry.id === editing) : undefined;
  return (
    <>
      <SectionTitle
        aside={
          <label className="flex items-center gap-1">
            Eurodollars
            <CommitNumber
              aria-label="Eurodollars"
              className="w-20 py-0"
              min={0}
              value={character.eurobucks}
              onCommit={(amount) => dispatch({ type: "setEurobucks", amount })}
            />
          </label>
        }
      >
        Possessions
      </SectionTitle>
      {character.inventory.length === 0 ? (
        <p className="text-sm text-neutral-500">Les poches sont vides.</p>
      ) : (
        <ul className="text-sm">
          {character.inventory.map((instance) => {
            const entry = find(instance.ref.id);
            const name =
              instance.customName ??
              (entry ? localize(entry.name) : `${instance.ref.id} (introuvable)`);
            const homebrew = isHomebrewId(instance.ref.id);
            return (
              <li
                key={instance.instanceId}
                className="flex flex-wrap items-center gap-2 border-t border-neutral-100 py-1 first:border-t-0"
              >
                <span className="min-w-0 flex-1">
                  <span className="block">
                    {name}
                    {homebrew && (
                      <span className="ml-1 rounded bg-neutral-100 px-1 text-xs text-neutral-600">
                        maison
                      </span>
                    )}
                  </span>
                  {entry && entry.type !== "cyberware" && (
                    <span className="block text-xs text-neutral-500">
                      {KIND_NAMES[entry.type]}
                      {entry.type === "weapon" && ` · ${SKILL_NAMES[entry.data.skill]}`}
                      {entry.type === "armor" && ` · ${ARMOR_LOCATIONS[entry.data.location]}`}
                    </span>
                  )}
                </span>
                <CommitNumber
                  aria-label={`Quantité de ${name}`}
                  className="w-14 py-0"
                  min={0}
                  value={instance.quantity}
                  onCommit={(quantity) =>
                    dispatch({
                      type: "updateItem",
                      instanceId: instance.instanceId,
                      changes: { quantity },
                    })
                  }
                />
                {homebrew && (
                  <Button variant="ghost" onClick={() => setEditing(instance.ref.id)}>
                    Modifier
                  </Button>
                )}
                {homebrew && <PublishHomebrew entryId={instance.ref.id} />}
                <Button
                  variant="ghost"
                  aria-label={`Retirer ${name}`}
                  onClick={() => dispatch({ type: "removeItem", instanceId: instance.instanceId })}
                >
                  Retirer
                </Button>
              </li>
            );
          })}
        </ul>
      )}
      <SectionTitle>Ajouter</SectionTitle>
      <Picker
        types={["weapon", "armor", "gear"]}
        placeholder="Chercher une arme, une armure, de l'équipement"
        detail={(entry) => `${KIND_NAMES[entry.type]} · ${entry.data.price} ED`}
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
          Créer un objet absent de la liste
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
