/**
 * Onglet Combat : armes et leur jet d'attaque, armures portées et ablation,
 * blessures critiques.
 */
import { useState } from "react";
import { localize } from "../i18n.ts";
import { Button, CommitNumber, cx, SectionTitle } from "../ui.tsx";
import { useCprSheet } from "./context.ts";
import { ARMOR_LOCATIONS, SKILL_NAMES } from "./labels.ts";
import { Value } from "./Value.tsx";

function Weapons() {
  const { sheet, dispatch } = useCprSheet();
  if (sheet.weapons.length === 0) {
    return (
      <p className="text-sm text-neutral-500">Aucune arme : ajoutez-en depuis l'inventaire.</p>
    );
  }
  return (
    <table className="w-full text-sm">
      <thead className="text-left text-xs text-neutral-500">
        <tr>
          <th className="font-normal">Arme</th>
          <th className="font-normal">Attaque</th>
          <th className="font-normal">Dégâts</th>
          <th className="font-normal">CdT</th>
          <th className="font-normal">Chargeur</th>
          <th className="font-normal">En main</th>
        </tr>
      </thead>
      <tbody>
        {sheet.weapons.map((weapon) => (
          <tr key={weapon.instanceId} className="border-t border-neutral-100">
            <td className="py-1">
              <span className="block">{localize(weapon.name)}</span>
              <span className="block text-xs text-neutral-500">
                {SKILL_NAMES[weapon.skill]}
                {weapon.autofire && ` · tir automatique (${weapon.autofire})`}
              </span>
            </td>
            <td>
              <Value
                computed={weapon.attack}
                label={`Attaque avec ${localize(weapon.name)}`}
                className="font-semibold"
              />
              <span className="text-xs text-neutral-500"> + 1d10</span>
            </td>
            <td className="tabular-nums">{weapon.damage}</td>
            <td className="tabular-nums">{weapon.rof}</td>
            <td className="tabular-nums">{weapon.magazine ?? "—"}</td>
            <td>
              <input
                type="checkbox"
                aria-label={`${localize(weapon.name)} en main`}
                checked={weapon.equipped}
                onChange={(event) =>
                  dispatch({
                    type: "updateItem",
                    instanceId: weapon.instanceId,
                    changes: { equipped: event.target.checked },
                  })
                }
              />
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function Armor() {
  const { character, sheet, find, dispatch } = useCprSheet();
  const pieces = character.inventory.flatMap((instance) => {
    const entry = find(instance.ref.id);
    return entry?.type === "armor" ? [{ instance, entry }] : [];
  });
  if (pieces.length === 0) {
    return (
      <p className="text-sm text-neutral-500">Aucune armure : ajoutez-en depuis l'inventaire.</p>
    );
  }
  // Les armures qui protègent effectivement : la meilleure de chaque emplacement.
  const active = new Set([sheet.armor.head.instanceId, sheet.armor.body.instanceId]);
  return (
    <>
      <ul className="text-sm">
        {pieces.map(({ instance, entry }) => {
          const sp = Math.max(0, entry.data.sp - instance.ablation);
          const name = instance.customName ?? localize(entry.name);
          return (
            <li
              key={instance.instanceId}
              className="flex flex-wrap items-center gap-2 border-t border-neutral-100 py-1 first:border-t-0"
            >
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  aria-label={`Porter ${name}`}
                  checked={instance.equipped}
                  onChange={(event) =>
                    dispatch({
                      type: "updateItem",
                      instanceId: instance.instanceId,
                      changes: { equipped: event.target.checked },
                    })
                  }
                />
                <span className={cx(active.has(instance.instanceId) && "font-medium")}>{name}</span>
              </label>
              <span className="text-xs text-neutral-500">
                {ARMOR_LOCATIONS[entry.data.location]}
                {entry.data.penalty > 0 && ` · malus −${entry.data.penalty}`}
              </span>
              <span className="ml-auto tabular-nums">
                PA {sp}
                {instance.ablation > 0 && (
                  <span className="text-xs text-neutral-500"> / {entry.data.sp}</span>
                )}
              </span>
              <Button
                aria-label={`Ablation de ${name} : −1 PA`}
                title="L'armure a été touchée : −1 PA"
                disabled={sp === 0}
                onClick={() => dispatch({ type: "ablateArmor", instanceId: instance.instanceId })}
              >
                −1
              </Button>
              <Button
                variant="ghost"
                disabled={instance.ablation === 0}
                onClick={() => dispatch({ type: "repairArmor", instanceId: instance.instanceId })}
              >
                Réparer
              </Button>
            </li>
          );
        })}
      </ul>
      {sheet.armor.penalty > 0 && (
        <p className="mt-1 text-xs text-neutral-500">
          Malus d'armure : −{sheet.armor.penalty} à RÉF, DEX et MOUV.
        </p>
      )}
    </>
  );
}

function Injuries() {
  const { character, dispatch } = useCprSheet();
  const [text, setText] = useState("");
  const add = () => {
    dispatch({ type: "addCriticalInjury", text });
    setText("");
  };
  return (
    <>
      <ul className="text-sm">
        {character.state.criticalInjuries.map((injury, index) => (
          <li key={index} className="flex items-center justify-between gap-2">
            <span>{injury}</span>
            <Button
              variant="ghost"
              aria-label={`Guérir : ${injury}`}
              onClick={() => dispatch({ type: "removeCriticalInjury", index })}
            >
              Guérie
            </Button>
          </li>
        ))}
      </ul>
      <form
        className="mt-1 flex gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          add();
        }}
      >
        <input
          aria-label="Nouvelle blessure critique"
          placeholder="Bras cassé, commotion…"
          value={text}
          onChange={(event) => setText(event.target.value)}
          className="min-w-0 flex-1 rounded-md border border-neutral-300 px-2 py-1 text-sm"
        />
        <Button type="submit" disabled={!text.trim()}>
          Ajouter
        </Button>
      </form>
      <label className="mt-2 flex items-center gap-2 text-sm">
        Malus de sauvegarde contre la mort
        <CommitNumber
          aria-label="Malus de sauvegarde contre la mort"
          className="w-12 py-0"
          min={0}
          value={character.state.deathSavePenalty}
          onCommit={(value) => dispatch({ type: "setDeathSavePenalty", value })}
        />
      </label>
    </>
  );
}

export function CombatTab() {
  return (
    <>
      <SectionTitle>Armes</SectionTitle>
      <Weapons />
      <SectionTitle>Armures</SectionTitle>
      <Armor />
      <SectionTitle>Blessures critiques</SectionTitle>
      <Injuries />
    </>
  );
}
