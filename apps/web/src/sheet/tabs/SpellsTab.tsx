import { useState } from "react";
import type { Dnd5eCharacter, Dnd5eContentEntry, SpellEntry } from "@polymorphe/dnd5e";
import { ABILITY_NAMES, localize, signed } from "../../i18n.ts";
import { Button, CommitInput, SectionTitle, Select } from "../../ui.tsx";
import { ContentPicker } from "../ContentPicker.tsx";
import { useSheet } from "../context.ts";
import { entryName } from "../labels.ts";
import { Value } from "../Value.tsx";
import { SpellSlots } from "./CombatTab.tsx";
import { Editable, useLocked } from "../../layout/consultation.tsx";
import { t } from "../../translate.ts";

type Find = (id: string) => Dnd5eContentEntry | undefined;

/** Libellé de la provenance d'un sort : la classe, l'objet, ou le texte libre. */
export function sourceName(source: SpellEntry["source"], find: Find): string {
  if (source.kind === "class") return entryName(find, source.classId);
  if (source.kind === "other") return source.label || t("Autre");
  return entryName(find, source.ref.id);
}

/**
 * Provenances proposées : les classes du personnage (lanceurs d'abord), les
 * objets de l'inventaire, et une saisie libre. La valeur d'une option est
 * `class:…`, `item:<instanceId>` ou `other`.
 */
function sourceOptions(
  character: Dnd5eCharacter,
  casterIds: readonly string[],
  classIds: readonly string[],
  find: Find,
): { value: string; label: string }[] {
  const classes = [...new Set([...casterIds, ...classIds])].map((id) => ({
    value: id,
    label: entryName(find, id),
  }));
  const items = character.inventory.map((item) => ({
    value: `instance:${item.instanceId}`,
    label: t("Objet : {0}", [item.customName || entryName(find, item.ref.id)]),
  }));
  return [...classes, ...items, { value: "other", label: t("Autre (texte libre)") }];
}

/** Valeur de la liste des provenances qui correspond à la provenance d'un sort. */
function sourceValue(source: SpellEntry["source"], character: Dnd5eCharacter): string {
  if (source.kind === "class") return source.classId;
  if (source.kind === "other") return "other";
  if (source.kind === "item") {
    const owned = character.inventory.find((item) => item.ref.id === source.ref.id);
    if (owned) return `instance:${owned.instanceId}`;
  }
  return "";
}

/**
 * Provenance correspondant à une valeur de la liste. `label` sert pour la
 * saisie libre ; `undefined` si la valeur ne désigne plus rien.
 */
function sourceFrom(
  value: string,
  label: string,
  character: Dnd5eCharacter,
): SpellEntry["source"] | undefined {
  if (value === "other") return { kind: "other", label };
  if (value.startsWith("instance:")) {
    const owned = character.inventory.find(
      (item) => item.instanceId === value.slice("instance:".length),
    );
    return owned ? { kind: "item", ref: owned.ref } : undefined;
  }
  return value ? { kind: "class", classId: value } : undefined;
}

/** Choix de la provenance d'un sort déjà connu. */
function SourceEditor({ index, spell }: { index: number; spell: SpellEntry }) {
  const { character, sheet, dispatch, find } = useSheet();
  const options = sourceOptions(
    character,
    sheet.spellcasting.classes.map((caster) => caster.classId),
    Object.keys(sheet.classLevels),
    find,
  );
  const value = sourceValue(spell.source, character);
  return (
    <div className="mt-1 flex flex-wrap items-center gap-2 pl-6 text-xs">
      <span className="text-muted">{t("Provenance")}</span>
      <Select
        aria-label={t("Provenance du sort")}
        placeholder={value ? undefined : sourceName(spell.source, find)}
        value={value}
        onChange={(next) => {
          const source = sourceFrom(next, "", character);
          if (source) dispatch({ type: "setSpellSource", index, source });
        }}
        options={options}
      />
      {spell.source.kind === "other" && (
        <CommitInput
          aria-label={t("Provenance libre")}
          placeholder={t("D'où vient ce sort ?")}
          value={spell.source.label}
          onCommit={(label) =>
            dispatch({ type: "setSpellSource", index, source: { kind: "other", label } })
          }
        />
      )}
    </div>
  );
}

/** Onglet des sorts : incantation par classe, emplacements, sorts connus. */
export function SpellsTab() {
  const { character, sheet, dispatch, find } = useSheet();
  const casters = sheet.spellcasting.classes;
  const options = sourceOptions(
    character,
    casters.map((caster) => caster.classId),
    Object.keys(sheet.classLevels),
    find,
  );
  const [chosenSource, setChosenSource] = useState("");
  const [freeLabel, setFreeLabel] = useState("");
  const locked = useLocked();
  // Provenance des sorts ajoutés : celle choisie, sinon la première classe de lanceur.
  const sourceKey = options.some((option) => option.value === chosenSource)
    ? chosenSource
    : (casters[0]?.classId ?? "");
  const newSource = sourceFrom(sourceKey, freeLabel, character);
  // Liste de sorts de référence pour l'indication « hors liste » : celle de la classe choisie.
  const classId = newSource?.kind === "class" ? newSource.classId : "";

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

  return (
    <div>
      {casters.length === 0 && (
        <p className="mb-2 text-sm text-muted">
          {t(
            "Aucune classe de lanceur de sorts. Un sort donné par un objet ou une autre source peut quand même s'ajouter ci-dessous.",
          )}
        </p>
      )}
      {casters.length > 0 && <SectionTitle>{t("Incantation")}</SectionTitle>}
      <ul className="text-sm">
        {casters.map((caster) => (
          <li key={caster.classId} className="flex items-center justify-between py-0.5">
            <span>
              {entryName(find, caster.classId)}{" "}
              <span className="text-xs text-muted">{ABILITY_NAMES[caster.ability]}</span>
            </span>
            <span>
              {t("DD")}{" "}
              <Value
                computed={caster.dc}
                label={t("DD de sauvegarde des sorts")}
                className="font-semibold"
              />
              {t(" · attaque ")}
              <Value
                computed={caster.attack}
                label={t("Bonus d'attaque des sorts")}
                format={signed}
                className="font-semibold"
              />
            </span>
          </li>
        ))}
      </ul>

      {/* Les emplacements se dépensent en partie, même en consultation. */}
      {casters.length > 0 && (
        <Editable>
          <SpellSlots />
        </Editable>
      )}

      <SectionTitle>{t("Sorts")}</SectionTitle>
      {known.length === 0 && (
        <p className="text-sm text-muted">{t("Ajoutez vos sorts avec la recherche ci-dessous.")}</p>
      )}
      <ul className="text-sm">
        {known.map(({ spell, index, entry }) => (
          <li key={index} className="border-b border-line py-1 last:border-b-0">
            <details>
              <summary className="flex cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  aria-label={t("Préparé : {0}", [entryName(find, spell.spellRef.id)])}
                  checked={spell.prepared}
                  onChange={(event) =>
                    dispatch({ type: "setSpellPrepared", index, prepared: event.target.checked })
                  }
                />
                <span className="flex-1">
                  {entryName(find, spell.spellRef.id)}{" "}
                  <span className="text-xs text-muted">· {sourceName(spell.source, find)}</span>
                </span>
                <span className="text-xs text-muted">
                  {entry?.type === "spell" &&
                    (entry.data.level === 0
                      ? t("sort mineur")
                      : t("niveau {0}", [entry.data.level]))}
                </span>
                <Button variant="ghost" onClick={() => dispatch({ type: "removeSpell", index })}>
                  {t("Retirer")}
                </Button>
              </summary>
              <SourceEditor index={index} spell={spell} />
              {entry?.type === "spell" && (
                <div className="mt-1 pl-6 text-xs text-ink-soft">
                  <p>
                    {localize(entry.data.castingTime)} · {localize(entry.data.range)} ·{" "}
                    {localize(entry.data.duration)}
                    {entry.data.concentration && t(" · concentration")}
                    {entry.data.ritual && t(" · rituel")}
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

      {!locked && <SectionTitle>{t("Ajouter un sort")}</SectionTitle>}
      <div className={locked ? "hidden" : "flex flex-col gap-2"}>
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="text-ink-soft">{t("Provenance")}</span>
          <Select
            aria-label={t("Provenance du sort ajouté")}
            placeholder={sourceKey ? undefined : t("Choisir une provenance")}
            value={sourceKey}
            onChange={setChosenSource}
            options={options}
          />
          {sourceKey === "other" && (
            <input
              aria-label={t("Provenance libre du sort ajouté")}
              placeholder={t("D'où vient ce sort ?")}
              className="rounded-field border border-line-strong px-2 py-1 text-sm"
              value={freeLabel}
              onChange={(event) => setFreeLabel(event.target.value)}
            />
          )}
        </div>
        <ContentPicker
          type="spell"
          placeholder={t("Chercher un sort")}
          detail={(spell) =>
            `${spell.data.level === 0 ? t("Sort mineur") : t("Niveau {0}", [spell.data.level])}${
              !classId || spell.data.classes.includes(classId)
                ? ""
                : t(" · hors de la liste de cette classe")
            }`
          }
          filter={(spell) => !character.spells.some((known) => known.spellRef.id === spell.id)}
          onPick={(spell) =>
            newSource &&
            dispatch({
              type: "addSpell",
              spell: {
                spellRef: { id: spell.id, revision: spell.revision },
                source: newSource,
                prepared: false,
              },
            })
          }
        />
      </div>
    </div>
  );
}
