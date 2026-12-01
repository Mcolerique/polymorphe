/**
 * Édition des choix offerts par les capacités : compétences, langues, styles
 * de combat, améliorations de caractéristiques ou dons…
 *
 * Les composants ne modifient rien eux-mêmes : ils signalent la nouvelle
 * réponse par `onChange`. L'onglet Construction l'applique directement au
 * personnage ; l'assistant de montée de niveau la garde dans son brouillon.
 */
import { useState } from "react";
import {
  entryAnswer,
  meetsPrerequisites,
  parseEntryAnswer,
  scoresOf,
  type OfferedChoice,
} from "@polymorphe/dnd5e";
import { LANGUAGE_NAMES, localize, optionLabel } from "../i18n.ts";
import { CommitInput, cx, Select } from "../ui.tsx";
import { useSheet } from "./context.ts";
import { entryName, sourceLabel } from "./labels.ts";
import { t } from "../translate.ts";

/**
 * Précise sur quoi porte un choix quand son nom ne le dit pas : une même
 * capacité « Maîtrises » peut offrir des compétences et des instruments.
 */
function choiceHint(offered: OfferedChoice): string {
  const { choice } = offered;
  if (choice.entryType === "feat") return "don";
  if (choice.features) return "";
  const [effect] = choice.effects;
  if (effect?.type === "grant" && effect.kind === "language") return "langues";
  if (choice.group && choice.options?.every((option) => !option.includes(":"))) {
    return t("caractéristiques");
  }
  const families = new Set((choice.options ?? []).map((option) => option.split(":")[0]));
  if (families.size !== 1) return "";
  if (families.has("skill")) {
    return effect?.type === "proficiency" && effect.level === "expertise" ? "" : t("compétences");
  }
  if (families.has("tool")) return t("outils ou instruments");
  return "";
}

/**
 * Choix de langues sans liste d'options (« deux langues au choix ») : on
 * propose toutes les langues connues plutôt qu'une saisie libre.
 */
function isOpenLanguageChoice(offered: OfferedChoice): boolean {
  const { choice } = offered;
  const [effect] = choice.effects;
  return (
    !choice.options &&
    !choice.entryType &&
    !choice.features &&
    effect?.type === "grant" &&
    effect.kind === "language"
  );
}

/** Les options proposées pour un choix, avec leur libellé. */
function useOptions(offered: OfferedChoice): { value: string; label: string }[] {
  const { entries, find, sheet } = useSheet();
  const { choice } = offered;

  // Choix d'une entrée de contenu : tous les dons connus, à leur révision courante.
  if (choice.entryType) {
    const scores = scoresOf(sheet);
    return entries
      .filter((entry) => entry.type === choice.entryType)
      .map((entry) => {
        const prerequisites = entry.type === "feat" ? entry.data.prerequisites : [];
        const unmet = !meetsPrerequisites(prerequisites, scores);
        return {
          value: entryAnswer(entry),
          label: `${localize(entry.name)}${unmet ? t(" (prérequis non remplis)") : ""}`,
        };
      });
  }

  if (isOpenLanguageChoice(offered)) {
    return Object.entries(LANGUAGE_NAMES).map(([value, label]) => ({ value, label }));
  }

  // Options à effets : leur nom est porté par la capacité de l'option.
  if (choice.features) {
    return choice.features.map((option) => ({ value: option.id, label: localize(option.name) }));
  }

  return (choice.options ?? []).map((option) => {
    const [family, name] = option.split(":");
    // Un objet ou un sort porte son nom ; le reste (compétences, langues…) est traduit.
    if (name && family !== "skill" && find(`item:${name}`)) {
      return { value: option, label: entryName(find, `item:${name}`) };
    }
    if (find(option)) return { value: option, label: entryName(find, option) };
    return { value: option, label: optionLabel(option) };
  });
}

/** Les réponses à un choix : une liste déroulante ou un champ libre par réponse attendue. */
export function ChoiceEditor({
  offered,
  onChange,
  title = true,
}: {
  offered: OfferedChoice;
  onChange(values: string[]): void;
  /** Faux pour masquer le titre, quand le choix est affiché dans un groupe. */
  title?: boolean;
}) {
  const { find } = useSheet();
  const { choice, values } = offered;
  const options = useOptions(offered).sort((a, b) => a.label.localeCompare(b.label, "fr"));

  /** Remplace la réponse d'un emplacement et renvoie la liste sans les vides. */
  const setSlot = (slot: number, value: string) => {
    const next = Array.from({ length: choice.count }, (_, index) =>
      index === slot ? value : (values[index] ?? ""),
    ).filter(Boolean);
    onChange(next);
  };

  // Description de l'option ou du don retenu, pour savoir ce qu'on choisit.
  const details = values.flatMap((value) => {
    const option = choice.features?.find((candidate) => candidate.id === value);
    if (option?.description) return [localize(option.description)];
    const ref = choice.entryType ? parseEntryAnswer(value) : undefined;
    const entry = ref && find(ref.id);
    if (entry?.type === "feat" && entry.data.description) return [localize(entry.data.description)];
    return [];
  });

  return (
    <div className="py-1">
      {title && (
        <p className="text-sm">
          {sourceLabel(find, offered.source)}
          {choiceHint(offered) && (
            <span className="text-xs text-neutral-500"> · {choiceHint(offered)}</span>
          )}
          {values.length < choice.count && (
            <span className="ml-2 rounded bg-amber-100 px-1.5 py-0.5 text-xs text-amber-800">
              {choice.count - values.length} {t("à choisir")}
            </span>
          )}
        </p>
      )}
      <div className="mt-1 flex flex-wrap gap-2">
        {Array.from({ length: choice.count }, (_, slot) => {
          const current = values[slot] ?? "";
          // Sans liste d'options ni contenu à choisir, la saisie est libre.
          if (
            !choice.options &&
            !choice.entryType &&
            !choice.features &&
            !isOpenLanguageChoice(offered)
          ) {
            return (
              <CommitInput
                key={slot}
                aria-label={t("Réponse {0}", [slot + 1])}
                placeholder={t("Saisie libre")}
                value={current}
                onCommit={(value) => setSlot(slot, value.trim())}
              />
            );
          }
          // Une réponse déjà prise ailleurs n'est plus proposée, sauf choix répétable.
          const available = options.filter(
            (option) =>
              choice.repeatable || option.value === current || !values.includes(option.value),
          );
          return (
            <Select
              key={slot}
              aria-label={t("Réponse {0}", [slot + 1])}
              placeholder={t("À choisir")}
              value={current}
              onChange={(value) => setSlot(slot, value)}
              options={available}
            />
          );
        })}
      </div>
      {details.map((detail, index) => (
        <p key={index} className="mt-1 text-xs whitespace-pre-line text-neutral-600">
          {detail}
        </p>
      ))}
      {choice.entryType && options.length === 0 && (
        <p className="mt-1 text-xs text-neutral-500">
          {t("Aucun don n'est disponible dans le contenu.")}
        </p>
      )}
    </div>
  );
}

/** Libellé d'une alternative dans un groupe. */
function alternativeLabel(offered: OfferedChoice): string {
  if (offered.choice.name) return localize(offered.choice.name);
  if (offered.choice.entryType === "feat") return t("Prendre un don");
  if (offered.choice.group) return t("Améliorer les caractéristiques");
  return offered.key;
}

/**
 * Un groupe d'alternatives : on choisit d'abord laquelle, puis on y répond.
 * Changer d'alternative efface les réponses de l'autre.
 */
function ChoiceGroup({
  members,
  onChange,
}: {
  members: OfferedChoice[];
  onChange(offered: OfferedChoice, values: string[]): void;
}) {
  const { find } = useSheet();
  const answered = members.find((member) => member.values.length > 0);
  const [picked, setPicked] = useState(answered?.key ?? members[0]?.key);
  const active = answered ?? members.find((member) => member.key === picked) ?? members[0];
  const first = members[0];
  if (!active || !first) return null;
  const complete = members.some((member) => member.values.length >= member.choice.count);

  return (
    <div className="py-1">
      <p className="text-sm">
        {sourceLabel(find, first.source)}
        {!complete && (
          <span className="ml-2 rounded bg-amber-100 px-1.5 py-0.5 text-xs text-amber-800">
            {t("à choisir")}
          </span>
        )}
      </p>
      <div role="radiogroup" className="mt-1 flex flex-wrap gap-3 text-sm">
        {members.map((member) => (
          <label key={member.key} className="flex items-center gap-1">
            <input
              type="radio"
              name={`${first.source}/${first.choice.group}`}
              checked={member.key === active.key}
              onChange={() => {
                setPicked(member.key);
                for (const other of members) {
                  if (other.key !== member.key && other.values.length > 0) onChange(other, []);
                }
              }}
            />
            {alternativeLabel(member)}
          </label>
        ))}
      </div>
      <ChoiceEditor
        offered={active}
        title={false}
        onChange={(values) => onChange(active, values)}
      />
    </div>
  );
}

/** Liste de choix, en regroupant les alternatives d'une même capacité. */
export function ChoiceList({
  choices,
  onChange,
  className,
}: {
  choices: readonly OfferedChoice[];
  onChange(offered: OfferedChoice, values: string[]): void;
  className?: string;
}) {
  // Regroupe les alternatives (même capacité, même groupe) en gardant l'ordre.
  const items: OfferedChoice[][] = [];
  const groups = new Map<string, OfferedChoice[]>();
  for (const offered of choices) {
    if (!offered.choice.group) {
      items.push([offered]);
      continue;
    }
    const id = `${offered.owner.kind}/${"index" in offered.owner ? offered.owner.index : ""}/${offered.source}/${offered.choice.group}`;
    let group = groups.get(id);
    if (!group) {
      group = [];
      groups.set(id, group);
      items.push(group);
    }
    group.push(offered);
  }

  return (
    <ul className={cx("divide-y divide-neutral-100", className)}>
      {items.map((members) => {
        const [first] = members;
        if (!first) return null;
        return (
          <li key={`${first.source}/${first.key}`}>
            {members.length > 1 ? (
              <ChoiceGroup members={members} onChange={onChange} />
            ) : (
              <ChoiceEditor offered={first} onChange={(values) => onChange(first, values)} />
            )}
          </li>
        );
      })}
    </ul>
  );
}
