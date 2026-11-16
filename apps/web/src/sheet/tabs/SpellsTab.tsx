import { useState } from "react";
import { ABILITY_NAMES, localize, signed } from "../../i18n.ts";
import { Button, SectionTitle, Select } from "../../ui.tsx";
import { ContentPicker } from "../ContentPicker.tsx";
import { useSheet } from "../context.ts";
import { entryName } from "../labels.ts";
import { Value } from "../Value.tsx";
import { SpellSlots } from "./CombatTab.tsx";

/** Onglet des sorts : incantation par classe, emplacements, sorts connus. */
export function SpellsTab() {
  const { character, sheet, dispatch, find } = useSheet();
  const casters = sheet.spellcasting.classes;
  const [chosenClass, setChosenClass] = useState("");
  // Classe à laquelle rattacher les sorts ajoutés : celle choisie, sinon la première.
  const classId = casters.some((caster) => caster.classId === chosenClass)
    ? chosenClass
    : (casters[0]?.classId ?? "");

  // Sorts regroupés par niveau, en gardant leur position pour les actions.
  const known = character.spells
    .map((spell, index) => ({ spell, index, entry: find(spell.spellRef.id) }))
    .sort((a, b) => {
      const levelA = a.entry?.type === "spell" ? a.entry.data.level : 0;
      const levelB = b.entry?.type === "spell" ? b.entry.data.level : 0;
      return (
        levelA - levelB ||
        entryName(find, a.spell.spellRef.id).localeCompare(
          entryName(find, b.spell.spellRef.id),
          "fr",
        )
      );
    });

  if (casters.length === 0) {
    return (
      <p className="text-sm text-neutral-500">
        Ce personnage ne lance pas de sorts. Les sorts apparaîtront ici dès qu'une classe de lanceur
        sera ajoutée.
      </p>
    );
  }

  return (
    <div>
      <SectionTitle>Incantation</SectionTitle>
      <ul className="text-sm">
        {casters.map((caster) => (
          <li key={caster.classId} className="flex items-center justify-between py-0.5">
            <span>
              {entryName(find, caster.classId)}{" "}
              <span className="text-xs text-neutral-500">{ABILITY_NAMES[caster.ability]}</span>
            </span>
            <span>
              DD{" "}
              <Value
                computed={caster.dc}
                label="DD de sauvegarde des sorts"
                className="font-semibold"
              />
              {" · attaque "}
              <Value
                computed={caster.attack}
                label="Bonus d'attaque des sorts"
                format={signed}
                className="font-semibold"
              />
            </span>
          </li>
        ))}
      </ul>

      <SpellSlots />

      <SectionTitle>Sorts</SectionTitle>
      {known.length === 0 && (
        <p className="text-sm text-neutral-500">Ajoutez vos sorts avec la recherche ci-dessous.</p>
      )}
      <ul className="text-sm">
        {known.map(({ spell, index, entry }) => (
          <li key={index} className="border-b border-neutral-100 py-1 last:border-b-0">
            <details>
              <summary className="flex cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  aria-label={`Préparé : ${entryName(find, spell.spellRef.id)}`}
                  checked={spell.prepared}
                  onChange={(event) =>
                    dispatch({ type: "setSpellPrepared", index, prepared: event.target.checked })
                  }
                />
                <span className="flex-1">{entryName(find, spell.spellRef.id)}</span>
                <span className="text-xs text-neutral-500">
                  {entry?.type === "spell" &&
                    (entry.data.level === 0 ? "sort mineur" : `niveau ${entry.data.level}`)}
                </span>
                <Button variant="ghost" onClick={() => dispatch({ type: "removeSpell", index })}>
                  Retirer
                </Button>
              </summary>
              {entry?.type === "spell" && (
                <div className="mt-1 pl-6 text-xs text-neutral-600">
                  <p>
                    {localize(entry.data.castingTime)} · {localize(entry.data.range)} ·{" "}
                    {localize(entry.data.duration)}
                    {entry.data.concentration && " · concentration"}
                    {entry.data.ritual && " · rituel"}
                  </p>
                  <p className="mt-1 whitespace-pre-line">{localize(entry.data.description)}</p>
                  {entry.data.higherLevels && (
                    <p className="mt-1 whitespace-pre-line">{localize(entry.data.higherLevels)}</p>
                  )}
                </div>
              )}
            </details>
          </li>
        ))}
      </ul>

      <SectionTitle>Ajouter un sort</SectionTitle>
      <div className="flex flex-col gap-2">
        {casters.length > 1 && (
          <Select
            aria-label="Classe du sort ajouté"
            value={classId}
            onChange={setChosenClass}
            options={casters.map((caster) => ({
              value: caster.classId,
              label: entryName(find, caster.classId),
            }))}
          />
        )}
        <ContentPicker
          type="spell"
          placeholder="Chercher un sort"
          detail={(spell) =>
            `${spell.data.level === 0 ? "Sort mineur" : `Niveau ${spell.data.level}`}${
              spell.data.classes.includes(classId) ? "" : " · hors de la liste de cette classe"
            }`
          }
          filter={(spell) => !character.spells.some((known) => known.spellRef.id === spell.id)}
          onPick={(spell) =>
            dispatch({
              type: "addSpell",
              spell: {
                spellRef: { id: spell.id, revision: spell.revision },
                source: { kind: "class", classId },
                prepared: false,
              },
            })
          }
        />
      </div>
    </div>
  );
}
