import { useState } from "react";
import { isValidFormula, type Ref } from "@polymorphe/core";
import { ABILITIES, type Dnd5eContentEntry, type OfferedChoice } from "@polymorphe/dnd5e";
import { ABILITY_NAMES, localize, optionLabel } from "../../i18n.ts";
import { Button, CommitInput, CommitNumber, SectionTitle, Select } from "../../ui.tsx";
import { useSheet } from "../context.ts";
import { entryName, sourceLabel } from "../labels.ts";

/** Options d'une liste déroulante pour les entrées d'un type, triées par nom. */
function useEntryOptions(
  type: Dnd5eContentEntry["type"],
  filter: (entry: Dnd5eContentEntry) => boolean = () => true,
) {
  const { entries } = useSheet();
  return entries
    .filter((entry) => entry.type === type && filter(entry))
    .map((entry) => ({ value: entry.id, label: localize(entry.name) }))
    .sort((a, b) => a.label.localeCompare(b.label, "fr"));
}

/**
 * Précise sur quoi porte un choix quand son nom ne le dit pas : une même
 * capacité « Maîtrises » peut offrir des compétences et des instruments.
 */
function choiceHint(offered: OfferedChoice): string {
  const [effect] = offered.choice.effects;
  if (effect?.type === "grant" && effect.kind === "language") return "langues";
  const families = new Set((offered.choice.options ?? []).map((option) => option.split(":")[0]));
  if (families.size !== 1) return "";
  if (families.has("skill"))
    return effect?.type === "proficiency" && effect.level === "expertise" ? "" : "compétences";
  if (families.has("tool")) return "outils ou instruments";
  return "";
}

/** Les réponses à un choix : une liste déroulante ou un champ libre par réponse attendue. */
function ChoiceEditor({ offered }: { offered: OfferedChoice }) {
  const { dispatch, find } = useSheet();
  const { choice, values, owner } = offered;

  /** Libellé d'une option : un objet ou un sort porte son nom, le reste est traduit. */
  const label = (option: string): string => {
    const [family, name] = option.split(":");
    if (name && find(`item:${name}`) && family !== "skill") return entryName(find, `item:${name}`);
    if (find(option)) return entryName(find, option);
    return optionLabel(option);
  };

  /** Remplace la réponse d'un emplacement et enregistre la liste sans les vides. */
  const setSlot = (slot: number, value: string) => {
    const next = Array.from({ length: choice.count }, (_, index) =>
      index === slot ? value : (values[index] ?? ""),
    ).filter(Boolean);
    dispatch({ type: "setChoice", owner, choiceId: choice.id, values: next });
  };

  return (
    <li className="py-1">
      <p className="text-sm">
        {sourceLabel(find, offered.source)}
        {choiceHint(offered) && (
          <span className="text-xs text-neutral-500"> · {choiceHint(offered)}</span>
        )}
        {values.length < choice.count && (
          <span className="ml-2 rounded bg-amber-100 px-1.5 py-0.5 text-xs text-amber-800">
            {choice.count - values.length} à choisir
          </span>
        )}
      </p>
      <div className="mt-1 flex flex-wrap gap-2">
        {Array.from({ length: choice.count }, (_, slot) => {
          const current = values[slot] ?? "";
          if (!choice.options) {
            return (
              <CommitInput
                key={slot}
                aria-label={`Réponse ${slot + 1}`}
                placeholder="Saisie libre"
                value={current}
                onCommit={(value) => setSlot(slot, value.trim())}
              />
            );
          }
          // Une réponse déjà prise ailleurs n'est plus proposée, sauf choix répétable.
          const options = choice.options
            .filter((option) => choice.repeatable || option === current || !values.includes(option))
            .map((option) => ({ value: option, label: label(option) }))
            .sort((a, b) => a.label.localeCompare(b.label, "fr"));
          return (
            <Select
              key={slot}
              aria-label={`Réponse ${slot + 1}`}
              placeholder="À choisir"
              value={current}
              onChange={(value) => setSlot(slot, value)}
              options={options}
            />
          );
        })}
      </div>
    </li>
  );
}

/** Formulaire d'ajout d'un ajustement manuel : bonus chiffré ou maîtrise. */
function CustomEffectForm() {
  const { dispatch } = useSheet();
  const [label, setLabel] = useState("");
  const [kind, setKind] = useState("bonus");
  const [target, setTarget] = useState("");
  const [value, setValue] = useState("1");
  const [error, setError] = useState("");

  const add = () => {
    if (!target.trim()) return setError("Indiquez la cible, par exemple ac ou skill:stealth.");
    if (kind === "bonus" && !isValidFormula(value)) {
      return setError("La valeur doit être un nombre ou une formule, par exemple 2 ou mod.cha.");
    }
    setError("");
    dispatch({
      type: "addCustomEffect",
      label: label.trim() || "Ajustement manuel",
      effect:
        kind === "bonus"
          ? { type: "bonus", target: target.trim(), value }
          : { type: "proficiency", target: target.trim(), level: "full" },
    });
    setLabel("");
    setTarget("");
  };

  const field = "rounded-md border border-neutral-300 px-2 py-1 text-sm";
  return (
    <div className="mt-2">
      <div className="flex flex-wrap items-center gap-2">
        <input
          className={field}
          aria-label="Origine de l'ajustement"
          placeholder="Origine : MJ, objet…"
          value={label}
          onChange={(event) => setLabel(event.target.value)}
        />
        <Select
          aria-label="Type d'ajustement"
          value={kind}
          onChange={setKind}
          options={[
            { value: "bonus", label: "Bonus" },
            { value: "proficiency", label: "Maîtrise" },
          ]}
        />
        <input
          className={field}
          aria-label="Cible de l'ajustement"
          placeholder="Cible : ac, weapon:whip…"
          value={target}
          onChange={(event) => {
            setTarget(event.target.value);
            setError("");
          }}
        />
        {kind === "bonus" && (
          <input
            className={`${field} w-24`}
            aria-label="Valeur du bonus"
            value={value}
            onChange={(event) => {
              setValue(event.target.value);
              setError("");
            }}
          />
        )}
        <Button onClick={add}>Ajouter</Button>
      </div>
      {error && <p className="mt-1 text-xs text-red-700">{error}</p>}
    </div>
  );
}

/** Onglet de construction : tout ce qui définit le personnage, hors partie. */
export function BuildTab() {
  const { character, sheet, dispatch, find } = useSheet();
  const [newClass, setNewClass] = useState("");

  const races = useEntryOptions("race");
  const subraces = useEntryOptions(
    "subrace",
    (entry) => entry.type === "subrace" && entry.data.raceId === character.race?.ref.id,
  );
  const backgrounds = useEntryOptions("background");
  const classes = useEntryOptions("class");
  const subclasses = useEntryOptions("subclass");

  /** Référence vers la révision courante d'une entrée, ou `null` pour l'option vide. */
  const refOf = (id: string): Ref | null => {
    const entry = find(id);
    return entry ? { id: entry.id, revision: entry.revision } : null;
  };

  const addLevel = () => {
    const entry = find(newClass);
    if (entry?.type !== "class") return;
    const die = entry.data.hitDie;
    dispatch({
      type: "addLevel",
      class: { id: entry.id, revision: entry.revision },
      // Dé de vie maximal au tout premier niveau, moyenne ensuite. Modifiable après coup.
      hp: { mode: "average", value: character.levels.length === 0 ? die : die / 2 + 1 },
    });
  };

  // Rang de chaque niveau dans sa classe, et sous-classe en cours de chaque classe.
  const classRank = new Map<string, number>();
  const subclassOf = new Map<string, string>();
  for (const level of character.levels) {
    if (level.subclass) subclassOf.set(level.class.id, level.subclass.id);
  }

  return (
    <div>
      <SectionTitle>Caractéristiques de base</SectionTitle>
      <p className="mb-1 text-xs text-neutral-500">
        Avant les bonus de race et de niveau, qui s'ajoutent tout seuls.
      </p>
      <div className="flex flex-wrap gap-3 text-sm">
        {ABILITIES.map((ability) => (
          <label key={ability} className="flex items-center gap-1">
            {ABILITY_NAMES[ability]}
            <CommitNumber
              min={1}
              max={30}
              className="w-14"
              value={character.abilities[ability]}
              onCommit={(score) => dispatch({ type: "setAbility", ability, score })}
            />
          </label>
        ))}
      </div>

      <SectionTitle>Origine</SectionTitle>
      <div className="flex flex-wrap gap-2">
        <Select
          aria-label="Race"
          placeholder="Race"
          value={character.race?.ref.id ?? ""}
          onChange={(id) => dispatch({ type: "setRace", ref: refOf(id) })}
          options={races}
        />
        {subraces.length > 0 && (
          <Select
            aria-label="Sous-race"
            placeholder="Sous-race"
            value={character.subrace?.ref.id ?? ""}
            onChange={(id) => dispatch({ type: "setSubrace", ref: refOf(id) })}
            options={subraces}
          />
        )}
        <Select
          aria-label="Historique"
          placeholder="Historique"
          value={character.background?.ref.id ?? ""}
          onChange={(id) => dispatch({ type: "setBackground", ref: refOf(id) })}
          options={backgrounds}
        />
      </div>

      <SectionTitle>Niveaux</SectionTitle>
      {character.levels.length === 0 && (
        <p className="text-sm text-neutral-500">
          Ajoutez un premier niveau pour choisir la classe.
        </p>
      )}
      <ol className="text-sm">
        {character.levels.map((level, index) => {
          const rank = (classRank.get(level.class.id) ?? 0) + 1;
          classRank.set(level.class.id, rank);
          const options = subclasses.filter((option) => {
            const entry = find(option.value);
            return entry?.type === "subclass" && entry.data.classId === level.class.id;
          });
          return (
            <li key={index} className="flex flex-wrap items-center gap-2 py-0.5">
              <span className="w-6 text-neutral-500 tabular-nums">{index + 1}</span>
              <span className="w-36">
                {entryName(find, level.class.id)} {rank}
              </span>
              <label className="flex items-center gap-1 text-xs text-neutral-500">
                PV gagnés
                <CommitNumber
                  min={1}
                  className="w-14"
                  value={level.hp.value}
                  onCommit={(value) =>
                    dispatch({ type: "setLevelHp", index, hp: { mode: "rolled", value } })
                  }
                />
              </label>
              {/* La sous-classe se règle sur le premier niveau de la classe. */}
              {rank === 1 && options.length > 0 && (
                <Select
                  aria-label={`Sous-classe : ${entryName(find, level.class.id)}`}
                  placeholder="Sous-classe"
                  value={subclassOf.get(level.class.id) ?? ""}
                  onChange={(id) =>
                    dispatch({ type: "setSubclass", levelIndex: index, ref: refOf(id) })
                  }
                  options={options}
                />
              )}
            </li>
          );
        })}
      </ol>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <Select
          aria-label="Classe du nouveau niveau"
          placeholder="Classe"
          value={newClass}
          onChange={setNewClass}
          options={classes}
        />
        <Button onClick={addLevel} disabled={!newClass || character.levels.length >= 20}>
          Ajouter un niveau
        </Button>
        <Button
          variant="ghost"
          onClick={() => dispatch({ type: "removeLastLevel" })}
          disabled={character.levels.length === 0}
        >
          Retirer le dernier niveau
        </Button>
      </div>

      <SectionTitle>Choix</SectionTitle>
      {sheet.choices.length === 0 && (
        <p className="text-sm text-neutral-500">
          Les choix offerts par la race, l'historique et les classes apparaîtront ici.
        </p>
      )}
      <ul>
        {sheet.choices.map((offered) => (
          <ChoiceEditor key={`${offered.source}/${offered.choice.id}`} offered={offered} />
        ))}
      </ul>

      <SectionTitle>Ajustements manuels</SectionTitle>
      <p className="text-xs text-neutral-500">
        Pour une décision du MJ ou un objet absent du contenu. Les valeurs forcées se règlent en
        cliquant sur la valeur concernée.
      </p>
      <ul className="mt-1 text-sm">
        {character.customEffects.map(({ label, effect }, index) => (
          <li key={index} className="flex items-center justify-between gap-2 py-0.5">
            <span>
              {label}{" "}
              <span className="text-xs text-neutral-500">
                {effect.type === "bonus" && `bonus ${effect.value} à ${effect.target}`}
                {effect.type === "proficiency" && `maîtrise de ${effect.target}`}
                {effect.type !== "bonus" && effect.type !== "proficiency" && effect.type}
              </span>
            </span>
            <Button variant="ghost" onClick={() => dispatch({ type: "removeCustomEffect", index })}>
              Retirer
            </Button>
          </li>
        ))}
        {character.overrides.map((override) => (
          <li key={override.target} className="flex items-center justify-between gap-2 py-0.5">
            <span>
              Valeur forcée{" "}
              <span className="text-xs text-neutral-500">
                {override.target} = {override.value}
              </span>
            </span>
            <Button
              variant="ghost"
              onClick={() =>
                dispatch({ type: "setOverride", target: override.target, value: null })
              }
            >
              Retirer
            </Button>
          </li>
        ))}
      </ul>
      <CustomEffectForm />
    </div>
  );
}
