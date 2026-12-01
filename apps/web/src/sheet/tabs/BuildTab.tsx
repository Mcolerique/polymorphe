import { useState } from "react";
import { isValidFormula, type Ref } from "@polymorphe/core";
import { ABILITIES, type Dnd5eContentEntry } from "@polymorphe/dnd5e";
import { ABILITY_NAMES, localize } from "../../i18n.ts";
import { Button, CommitNumber, SectionTitle, Select } from "../../ui.tsx";
import { ChoiceList } from "../choices.tsx";
import { useSheet } from "../context.ts";
import { entryName } from "../labels.ts";
import { t } from "../../translate.ts";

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

/** Formulaire d'ajout d'un ajustement manuel : bonus chiffré ou maîtrise. */
function CustomEffectForm() {
  const { dispatch } = useSheet();
  const [label, setLabel] = useState("");
  const [kind, setKind] = useState("bonus");
  const [target, setTarget] = useState("");
  const [value, setValue] = useState("1");
  const [error, setError] = useState("");

  const add = () => {
    if (!target.trim()) return setError(t("Indiquez la cible, par exemple ac ou skill:stealth."));
    if (kind === "bonus" && !isValidFormula(value)) {
      return setError(t("La valeur doit être un nombre ou une formule, par exemple 2 ou mod.cha."));
    }
    setError("");
    dispatch({
      type: "addCustomEffect",
      label: label.trim() || t("Ajustement manuel"),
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
          aria-label={t("Origine de l'ajustement")}
          placeholder={t("Origine : MJ, objet…")}
          value={label}
          onChange={(event) => setLabel(event.target.value)}
        />
        <Select
          aria-label={t("Type d'ajustement")}
          value={kind}
          onChange={setKind}
          options={[
            { value: "bonus", label: t("Bonus") },
            { value: "proficiency", label: t("Maîtrise") },
          ]}
        />
        <input
          className={field}
          aria-label={t("Cible de l'ajustement")}
          placeholder={t("Cible : ac, weapon:whip…")}
          value={target}
          onChange={(event) => {
            setTarget(event.target.value);
            setError("");
          }}
        />
        {kind === "bonus" && (
          <input
            className={`${field} w-24`}
            aria-label={t("Valeur du bonus")}
            value={value}
            onChange={(event) => {
              setValue(event.target.value);
              setError("");
            }}
          />
        )}
        <Button onClick={add}>{t("Ajouter")}</Button>
      </div>
      {error && <p className="mt-1 text-xs text-red-700">{error}</p>}
    </div>
  );
}

/** Onglet de construction : tout ce qui définit le personnage, hors partie. */
export function BuildTab() {
  const { character, sheet, dispatch, find, openLevelUp } = useSheet();

  const races = useEntryOptions("race");
  const subraces = useEntryOptions(
    "subrace",
    (entry) => entry.type === "subrace" && entry.data.raceId === character.race?.ref.id,
  );
  const backgrounds = useEntryOptions("background");
  const subclasses = useEntryOptions("subclass");

  /** Référence vers la révision courante d'une entrée, ou `null` pour l'option vide. */
  const refOf = (id: string): Ref | null => {
    const entry = find(id);
    return entry ? { id: entry.id, revision: entry.revision } : null;
  };

  // Rang de chaque niveau dans sa classe, et sous-classe en cours de chaque classe.
  const classRank = new Map<string, number>();
  const subclassOf = new Map<string, string>();
  for (const level of character.levels) {
    if (level.subclass) subclassOf.set(level.class.id, level.subclass.id);
  }

  return (
    <div>
      <SectionTitle>{t("Caractéristiques de base")}</SectionTitle>
      <p className="mb-1 text-xs text-neutral-500">
        {t("Avant les bonus de race et de niveau, qui s'ajoutent tout seuls.")}
      </p>
      <div className="flex flex-wrap gap-3 text-sm">
        {ABILITIES.map((ability) => (
          <label key={ability} className="flex items-center gap-1">
            {ABILITY_NAMES[ability]}
            <CommitNumber
              live
              min={1}
              max={30}
              className="w-14"
              value={character.abilities[ability]}
              onCommit={(score) => dispatch({ type: "setAbility", ability, score })}
            />
          </label>
        ))}
      </div>

      <SectionTitle>{t("Origine")}</SectionTitle>
      <div className="flex flex-wrap gap-2">
        <Select
          aria-label={t("Race")}
          placeholder={t("Race")}
          value={character.race?.ref.id ?? ""}
          onChange={(id) => dispatch({ type: "setRace", ref: refOf(id) })}
          options={races}
        />
        {subraces.length > 0 && (
          <Select
            aria-label={t("Sous-race")}
            placeholder={t("Sous-race")}
            value={character.subrace?.ref.id ?? ""}
            onChange={(id) => dispatch({ type: "setSubrace", ref: refOf(id) })}
            options={subraces}
          />
        )}
        <Select
          aria-label={t("Historique")}
          placeholder={t("Historique")}
          value={character.background?.ref.id ?? ""}
          onChange={(id) => dispatch({ type: "setBackground", ref: refOf(id) })}
          options={backgrounds}
        />
      </div>

      <SectionTitle>{t("Niveaux")}</SectionTitle>
      {character.levels.length === 0 && (
        <p className="text-sm text-neutral-500">
          {t("Montez au niveau 1 pour choisir la classe.")}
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
                {t("PV gagnés")}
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
                  aria-label={t("Sous-classe : {0}", [entryName(find, level.class.id)])}
                  placeholder={t("Sous-classe")}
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
        <Button onClick={openLevelUp} disabled={character.levels.length >= 20}>
          {t("Monter de niveau")}
        </Button>
        <Button
          variant="ghost"
          onClick={() => dispatch({ type: "removeLastLevel" })}
          disabled={character.levels.length === 0}
        >
          {t("Retirer le dernier niveau")}
        </Button>
      </div>

      <SectionTitle>{t("Choix")}</SectionTitle>
      {sheet.choices.length === 0 && (
        <p className="text-sm text-neutral-500">
          {t("Les choix offerts par la race, l'historique et les classes apparaîtront ici.")}
        </p>
      )}
      <ChoiceList
        choices={sheet.choices}
        onChange={(offered, values) =>
          dispatch({ type: "setChoice", owner: offered.owner, choiceId: offered.key, values })
        }
      />

      <SectionTitle>{t("Ajustements manuels")}</SectionTitle>
      <p className="text-xs text-neutral-500">
        {t(
          "Pour une décision du MJ ou un objet absent du contenu. Les valeurs forcées se règlent en cliquant sur la valeur concernée.",
        )}
      </p>
      <ul className="mt-1 text-sm">
        {character.customEffects.map(({ label, effect }, index) => (
          <li key={index} className="flex items-center justify-between gap-2 py-0.5">
            <span>
              {label}{" "}
              <span className="text-xs text-neutral-500">
                {effect.type === "bonus" && t("bonus {0} à {1}", [effect.value, effect.target])}
                {effect.type === "proficiency" && t("maîtrise de {0}", [effect.target])}
                {effect.type !== "bonus" && effect.type !== "proficiency" && effect.type}
              </span>
            </span>
            <Button variant="ghost" onClick={() => dispatch({ type: "removeCustomEffect", index })}>
              {t("Retirer")}
            </Button>
          </li>
        ))}
        {character.overrides.map((override) => (
          <li key={override.target} className="flex items-center justify-between gap-2 py-0.5">
            <span>
              {t("Valeur forcée")}{" "}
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
              {t("Retirer")}
            </Button>
          </li>
        ))}
      </ul>
      <CustomEffectForm />
    </div>
  );
}
