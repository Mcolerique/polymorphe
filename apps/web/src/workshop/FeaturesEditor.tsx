/**
 * Éditeur guidé de capacités (traits raciaux, aptitudes) et de leurs choix.
 *
 * Les choix se décrivent par des modèles courants plutôt que par le format
 * brut : « +1 à une caractéristique au choix », « maîtrise de deux
 * compétences parmi… », « une langue au choix », « options avec leurs propres
 * effets »… Un choix d'une forme inconnue (venu d'un contenu dupliqué) est
 * conservé tel quel, sans être modifiable ici.
 */
import { useEffect, useMemo, useState } from "react";
import {
  ABILITIES,
  SKILLS,
  type Choice,
  type Dnd5eContentEntry,
  type Feature,
} from "@polymorphe/dnd5e";
import { loadContent } from "../content.ts";
import { ABILITY_NAMES, LANGUAGE_NAMES, localize, SKILL_NAMES } from "../i18n.ts";
import { Button, Select } from "../ui.tsx";
import { frenchText } from "./editors.tsx";
import { EffectsEditor, effectProblems } from "./EffectsEditor.tsx";
import { DND5E_ID, TYPE_NAMES } from "./labels.ts";
import { t } from "../translate.ts";

/** Modèles de choix proposés. */
type ChoiceKind = "abilities" | "skills" | "languages" | "tools" | "options" | "plain" | "advanced";

const KINDS: { value: ChoiceKind; label: string }[] = [
  { value: "abilities", label: t("Bonus de caractéristique au choix") },
  { value: "skills", label: t("Compétences au choix") },
  { value: "languages", label: t("Langues au choix") },
  { value: "tools", label: t("Outils ou instruments au choix") },
  { value: "options", label: t("Options avec leurs propres effets") },
  { value: "plain", label: t("Choix sans effet calculé") },
];

/** Reconnaît le modèle d'un choix existant. */
function kindOf(choice: Choice): ChoiceKind {
  if (choice.features) return "options";
  if (choice.entryType) return "advanced";
  const [effect] = choice.effects;
  if (!effect) return "plain";
  if (choice.effects.length > 1) return "advanced";
  if (effect.type === "bonus" && effect.target === "ability:$choice") return "abilities";
  if (effect.type === "grant" && effect.kind === "language" && effect.value === "$choice") {
    return "languages";
  }
  if (effect.type === "proficiency" && effect.target === "tool:$choice") return "tools";
  if (
    effect.type === "proficiency" &&
    effect.target === "$choice" &&
    (choice.options ?? []).every((option) => option.startsWith("skill:"))
  ) {
    return "skills";
  }
  return "advanced";
}

/** Un choix neuf du modèle demandé, en gardant son identifiant et son nombre de réponses. */
function blankChoice(kind: ChoiceKind, id: string, count = 1): Choice {
  const base = { id, count, repeatable: false };
  switch (kind) {
    case "abilities":
      return {
        ...base,
        options: [...ABILITIES],
        effects: [{ type: "bonus", target: "ability:$choice", value: "1" }],
      };
    case "skills":
      return {
        ...base,
        options: SKILLS.map((skill) => `skill:${skill}`),
        effects: [{ type: "proficiency", target: "$choice", level: "full" }],
      };
    case "languages":
      return { ...base, effects: [{ type: "grant", kind: "language", value: "$choice" }] };
    case "tools":
      return { ...base, effects: [{ type: "proficiency", target: "tool:$choice", level: "full" }] };
    case "options":
      return { ...base, options: [], features: [], effects: [] };
    default:
      return { ...base, options: [], effects: [] };
  }
}

const field = "rounded-md border border-neutral-300 px-2 py-1 text-sm";

/** Cases à cocher pour restreindre les options proposées. */
function OptionChecks({
  all,
  selected,
  onChange,
}: {
  all: readonly { value: string; label: string }[];
  selected: readonly string[];
  onChange(selected: string[]): void;
}) {
  return (
    <div className="flex flex-wrap gap-x-3 gap-y-1 text-sm">
      {all.map((option) => (
        <label key={option.value} className="flex items-center gap-1">
          <input
            type="checkbox"
            checked={selected.includes(option.value)}
            onChange={(event) =>
              onChange(
                event.target.checked
                  ? all
                      .map((item) => item.value)
                      .filter((value) => value === option.value || selected.includes(value))
                  : selected.filter((value) => value !== option.value),
              )
            }
          />
          {option.label}
        </label>
      ))}
    </div>
  );
}

/** Un choix : son modèle, le nombre de réponses, et ce que le modèle demande. */
function ChoiceEditor({ choice, onChange }: { choice: Choice; onChange(choice: Choice): void }) {
  const kind = kindOf(choice);
  const set = (changes: Partial<Choice>) => onChange({ ...choice, ...changes });
  const [effect] = choice.effects;

  return (
    <div className="flex flex-col gap-2 rounded-md border border-neutral-200 p-2">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        {kind === "advanced" ? (
          <span className="text-neutral-500">{t("Choix avancé (conservé tel quel)")}</span>
        ) : (
          <Select
            aria-label={t("Modèle de choix")}
            value={kind}
            onChange={(next) => onChange(blankChoice(next as ChoiceKind, choice.id, choice.count))}
            options={KINDS}
          />
        )}
        <label className="flex items-center gap-1">
          {t("réponses")}
          <input
            type="number"
            min={1}
            max={10}
            aria-label={t("Nombre de réponses")}
            className={`${field} w-16 text-right`}
            value={choice.count}
            onChange={(event) => set({ count: Math.max(1, Number(event.target.value) || 1) })}
          />
        </label>
        <input
          aria-label={t("Intitulé du choix")}
          placeholder={t("Intitulé (facultatif)")}
          className={`${field} min-w-40 flex-1`}
          value={localize(choice.name)}
          onChange={(event) =>
            set({ name: event.target.value ? frenchText(event.target.value) : undefined })
          }
        />
      </div>

      {kind === "abilities" && effect?.type === "bonus" && (
        <>
          <div className="flex flex-wrap items-center gap-2 text-sm">
            {t("Bonus")}
            <input
              aria-label={t("Valeur du bonus")}
              className={`${field} w-16`}
              value={effect.value}
              onChange={(event) => set({ effects: [{ ...effect, value: event.target.value }] })}
            />
            <label className="flex items-center gap-1">
              <input
                type="checkbox"
                checked={choice.repeatable}
                onChange={(event) => set({ repeatable: event.target.checked })}
              />
              {t("la même caractéristique peut être choisie plusieurs fois")}
            </label>
          </div>
          <OptionChecks
            all={ABILITIES.map((ability) => ({ value: ability, label: ABILITY_NAMES[ability] }))}
            selected={choice.options ?? []}
            onChange={(options) => set({ options })}
          />
        </>
      )}

      {kind === "skills" && effect?.type === "proficiency" && (
        <>
          <Select
            aria-label={t("Niveau de maîtrise")}
            value={effect.level}
            onChange={(level) =>
              set({ effects: [{ ...effect, level: level as typeof effect.level }] })
            }
            options={[
              { value: "full", label: t("Maîtrise") },
              { value: "expertise", label: t("Expertise") },
            ]}
          />
          <OptionChecks
            all={SKILLS.map((skill) => ({ value: `skill:${skill}`, label: SKILL_NAMES[skill] }))}
            selected={choice.options ?? []}
            onChange={(options) => set({ options })}
          />
        </>
      )}

      {kind === "languages" && (
        <>
          <label className="flex items-center gap-1 text-sm">
            <input
              type="checkbox"
              checked={!choice.options}
              onChange={(event) =>
                set({ options: event.target.checked ? undefined : Object.keys(LANGUAGE_NAMES) })
              }
            />
            {t("N'importe quelle langue (saisie libre)")}
          </label>
          {choice.options && (
            <OptionChecks
              all={Object.entries(LANGUAGE_NAMES).map(([value, label]) => ({ value, label }))}
              selected={choice.options}
              onChange={(options) => set({ options })}
            />
          )}
        </>
      )}

      {kind === "tools" && (
        <p className="text-xs text-neutral-500">
          {t("Le joueur saisit librement l'outil ou l'instrument.")}
        </p>
      )}

      {kind === "plain" && (
        <input
          aria-label={t("Options proposées")}
          className={field}
          placeholder={t("Options séparées par des virgules (vide : saisie libre)")}
          value={(choice.options ?? []).join(", ")}
          onChange={(event) => {
            const options = event.target.value
              .split(",")
              .map((option) => option.trim())
              .filter(Boolean);
            set({ options: options.length > 0 ? options : undefined });
          }}
        />
      )}

      {kind === "options" && (
        <OptionFeatures
          options={choice.features ?? []}
          onChange={(features) => set({ features, options: features.map((feature) => feature.id) })}
        />
      )}
    </div>
  );
}

type OptionFeature = NonNullable<Choice["features"]>[number];

/** Les options d'un choix « avec leurs propres effets » (ascendance, style…). */
function OptionFeatures({
  options,
  onChange,
}: {
  options: readonly OptionFeature[];
  onChange(options: OptionFeature[]): void;
}) {
  const update = (index: number, option: OptionFeature) =>
    onChange(options.map((current, position) => (position === index ? option : current)));
  return (
    <div className="flex flex-col gap-2 pl-3">
      {options.map((option, index) => (
        <div key={option.id} className="flex flex-col gap-1 border-l-2 border-neutral-200 pl-2">
          <div className="flex gap-2">
            <input
              aria-label={t("Nom de l'option")}
              placeholder={t("Nom de l'option : Dragon rouge")}
              className={`${field} flex-1`}
              value={localize(option.name)}
              onChange={(event) =>
                update(index, { ...option, name: frenchText(event.target.value) })
              }
            />
            <Button
              variant="ghost"
              onClick={() => onChange(options.filter((_, position) => position !== index))}
            >
              {t("Retirer l'option")}
            </Button>
          </div>
          <EffectsEditor
            effects={option.effects}
            onChange={(effects) => update(index, { ...option, effects })}
          />
        </div>
      ))}
      <Button
        className="self-start"
        onClick={() =>
          onChange([
            ...options,
            {
              id: uniqueId(
                "option",
                options.map((option) => option.id),
              ),
              name: frenchText(""),
              effects: [],
            },
          ])
        }
      >
        {t("Ajouter une option")}
      </Button>
    </div>
  );
}

/** Identifiant libre parmi ceux déjà pris : `option-1`, `option-2`… */
function uniqueId(prefix: string, taken: readonly string[]): string {
  let index = taken.length + 1;
  while (taken.includes(`${prefix}-${index}`)) index++;
  return `${prefix}-${index}`;
}

/** Une capacité : nom, niveau d'obtention, description, effets et choix. */
function FeatureEditor({
  feature,
  onChange,
  onRemove,
  levelLabel,
  forClass,
  minLevel,
}: {
  feature: Feature;
  onChange(feature: Feature): void;
  onRemove(): void;
  levelLabel: string;
  /** Niveau d'obtention le plus bas possible (niveau d'accès à la sous-classe). */
  minLevel: number;
  /** Aptitude de classe : au niveau 1, elle peut être réservée à la première classe ou au multiclassage. */
  forClass: boolean;
}) {
  const set = (changes: Partial<Feature>) => onChange({ ...feature, ...changes });
  return (
    <div className="flex flex-col gap-2 rounded-lg border border-neutral-300 p-3">
      <div className="flex flex-wrap items-center gap-2">
        <input
          aria-label={t("Nom de la capacité")}
          placeholder={t("Nom : Vision dans le noir")}
          className={`${field} min-w-48 flex-1 font-medium`}
          value={localize(feature.name)}
          onChange={(event) => set({ name: frenchText(event.target.value) })}
        />
        <label className="flex items-center gap-1 text-sm">
          {levelLabel}
          <input
            type="number"
            min={minLevel}
            max={20}
            aria-label={levelLabel}
            className={`${field} w-16 text-right`}
            value={feature.level}
            onChange={(event) =>
              set({ level: Math.min(Math.max(Number(event.target.value) || 1, 1), 20) })
            }
            // Le minimum s'applique en quittant le champ : pendant la saisie
            // de « 12 », le « 1 » ne doit pas sauter au minimum.
            onBlur={() => {
              if (feature.level < minLevel) set({ level: minLevel });
            }}
          />
        </label>
        {feature.level < minLevel && (
          <span className="text-xs text-amber-700">
            {t("La sous-classe n'est acquise qu'au niveau")} {minLevel}.
          </span>
        )}
        {forClass && feature.level === 1 && (
          <Select
            aria-label={t("Pour qui")}
            value={feature.only ?? ""}
            onChange={(only) => {
              // « Toujours » retire le champ plutôt que de le laisser vide.
              const next: Feature = { ...feature };
              if (only) next.only = only as "starting" | "multiclass";
              else delete next.only;
              onChange(next);
            }}
            options={[
              { value: "", label: t("Toujours") },
              { value: "starting", label: t("Première classe seulement") },
              { value: "multiclass", label: t("Prise en multiclassage seulement") },
            ]}
          />
        )}
        <Button variant="ghost" onClick={onRemove}>
          {t("Retirer la capacité")}
        </Button>
      </div>
      <textarea
        aria-label={t("Description de la capacité")}
        rows={2}
        placeholder={t("Texte de règles affiché sur la fiche")}
        className={`${field} w-full`}
        value={localize(feature.description)}
        onChange={(event) =>
          set({ description: event.target.value ? frenchText(event.target.value) : undefined })
        }
      />
      <p className="text-xs font-semibold tracking-wide text-neutral-500 uppercase">
        {t("Effets")}
      </p>
      <EffectsEditor effects={feature.effects} onChange={(effects) => set({ effects })} />
      <p className="text-xs font-semibold tracking-wide text-neutral-500 uppercase">
        {t("Choix du joueur")}
      </p>
      {feature.choices.map((choice, index) => (
        <div key={choice.id} className="flex items-start gap-2">
          <div className="flex-1">
            <ChoiceEditor
              choice={choice}
              onChange={(next) =>
                set({
                  choices: feature.choices.map((current, position) =>
                    position === index ? next : current,
                  ),
                })
              }
            />
          </div>
          <Button
            variant="ghost"
            onClick={() =>
              set({ choices: feature.choices.filter((_, position) => position !== index) })
            }
          >
            {t("Retirer")}
          </Button>
        </div>
      ))}
      <Button
        className="self-start"
        onClick={() =>
          set({
            choices: [
              ...feature.choices,
              blankChoice(
                "abilities",
                uniqueId(
                  "choice",
                  feature.choices.map((choice) => choice.id),
                ),
              ),
            ],
          })
        }
      >
        {t("Ajouter un choix")}
      </Button>
    </div>
  );
}

/** Une capacité du contenu, avec ce qui la porte. */
type KnownFeature = { key: string; feature: Feature; origin: string; text: string };

/** Types d'entrées dont les niveaux d'obtention comptent en niveaux de personnage. */
const CHARACTER_LEVEL_TYPES = new Set(["race", "subrace", "background"]);

/** Retire accents et majuscules, pour une recherche tolérante. */
function normalize(text: string): string {
  return text
    .normalize("NFD")
    .replaceAll(/\p{Diacritic}/gu, "")
    .toLowerCase();
}

/** Toutes les capacités du contenu (SRD et workshop), pour les reprendre. */
function useKnownFeatures(): KnownFeature[] | undefined {
  const [entries, setEntries] = useState<Dnd5eContentEntry[]>();
  useEffect(() => {
    loadContent(DND5E_ID)
      .then(setEntries)
      .catch(() => setEntries([]));
  }, []);
  return useMemo(() => {
    if (!entries) return undefined;
    // Une même capacité figure souvent dans plusieurs races (Vision dans le
    // noir) : les copies identiques sont regroupées, avec toutes leurs origines.
    const grouped = new Map<string, { feature: Feature; origins: string[] }>();
    for (const entry of entries) {
      if (!("features" in entry.data)) continue;
      for (const feature of entry.data.features) {
        if (!localize(feature.name).trim()) continue;
        // Hors race et historique, le niveau d'obtention est un niveau de
        // classe : il ne veut rien dire pour un trait racial.
        const copy = CHARACTER_LEVEL_TYPES.has(entry.type) ? feature : { ...feature, level: 1 };
        // L'identifiant change d'une entrée à l'autre : il n'entre pas dans la comparaison.
        const key = JSON.stringify({ ...copy, id: "" });
        const origin = `${TYPE_NAMES[entry.type] ?? entry.type} : ${localize(entry.name)}`;
        const group = grouped.get(key);
        if (group) group.origins.push(origin);
        else grouped.set(key, { feature: copy, origins: [origin] });
      }
    }
    return [...grouped.entries()].map(([key, { feature, origins }]) => {
      const origin = origins.length > 3 ? `${origins.slice(0, 3).join(", ")}…` : origins.join(", ");
      return {
        key,
        feature,
        origin,
        text: normalize(`${feature.name.fr ?? ""} ${feature.name.en} ${origins.join(" ")}`),
      };
    });
  }, [entries]);
}

/** Nombre de résultats affichés : au-delà, il faut préciser la recherche. */
const MAX_RESULTS = 15;

/**
 * Recherche d'une capacité existante (Vision dans le noir, Ascendance
 * féerique…) pour la copier, avec sa description, ses effets et ses choix.
 */
function ExistingFeaturePicker({
  onPick,
  onClose,
}: {
  onPick(feature: Feature): void;
  onClose(): void;
}) {
  const known = useKnownFeatures();
  const [query, setQuery] = useState("");
  const words = normalize(query).split(/\s+/).filter(Boolean);
  const matches =
    words.length === 0 || !known
      ? []
      : known.filter((item) => words.every((word) => item.text.includes(word)));

  return (
    <div className="flex flex-col gap-2 rounded-lg border border-neutral-400 p-3">
      <div className="flex items-center gap-2">
        <input
          type="search"
          autoFocus
          aria-label={t("Chercher une capacité existante")}
          placeholder={t("Chercher : vision dans le noir, ascendance féerique…")}
          className={`${field} flex-1`}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        <Button variant="ghost" onClick={onClose}>
          {t("Fermer")}
        </Button>
      </div>
      {!known && <p className="text-sm text-neutral-500">{t("Chargement du contenu…")}</p>}
      {known && words.length > 0 && matches.length === 0 && (
        <p className="text-sm text-neutral-500">{t("Aucune capacité ne correspond.")}</p>
      )}
      <ul className="text-sm">
        {matches.slice(0, MAX_RESULTS).map((item) => (
          <li
            key={item.key}
            className="flex items-start gap-2 border-b border-neutral-100 py-1 last:border-b-0"
          >
            <span className="min-w-0 flex-1">
              <span className="font-medium">{localize(item.feature.name)}</span>{" "}
              <span className="text-xs text-neutral-500">{item.origin}</span>
              {item.feature.description && (
                <span className="line-clamp-2 block text-xs text-neutral-600">
                  {localize(item.feature.description)}
                </span>
              )}
            </span>
            <Button onClick={() => onPick(item.feature)}>{t("Reprendre")}</Button>
          </li>
        ))}
      </ul>
      {matches.length > MAX_RESULTS && (
        <p className="text-xs text-neutral-500">
          {matches.length} {t("résultats : précisez la recherche.")}
        </p>
      )}
    </div>
  );
}

/** Liste de capacités modifiable. */
export function FeaturesEditor({
  features,
  onChange,
  levelLabel = t("Niveau"),
  forClass = false,
  minLevel = 1,
}: {
  features: readonly Feature[];
  onChange(features: Feature[]): void;
  /** Ce que signifie le niveau d'obtention : niveau du personnage, de classe… */
  levelLabel?: string;
  /** Aptitudes d'une classe : réservables à la première classe ou au multiclassage. */
  forClass?: boolean;
  /**
   * Niveau d'obtention le plus bas : pour une sous-classe, le niveau où elle se
   * choisit. Les capacités ajoutées ou reprises partent de ce niveau.
   */
  minLevel?: number;
}) {
  const [picking, setPicking] = useState(false);

  /** Ajoute une copie indépendante d'une capacité existante. */
  const addCopy = (picked: Feature) => {
    const copy = structuredClone(picked);
    const taken = features.map((feature) => feature.id);
    // Deux capacités d'une même entrée ne peuvent pas partager un identifiant.
    const id = taken.includes(copy.id) ? uniqueId(copy.id, taken) : copy.id;
    onChange([...features, { ...copy, id, level: Math.max(copy.level, minLevel) }]);
    setPicking(false);
  };

  return (
    <div className="flex flex-col gap-3">
      {features.length === 0 && (
        <p className="text-sm text-neutral-500">{t("Aucune capacité pour l'instant.")}</p>
      )}
      {features.map((feature, index) => (
        <FeatureEditor
          key={feature.id}
          feature={feature}
          levelLabel={levelLabel}
          forClass={forClass}
          minLevel={minLevel}
          onChange={(next) =>
            onChange(features.map((current, position) => (position === index ? next : current)))
          }
          onRemove={() => onChange(features.filter((_, position) => position !== index))}
        />
      ))}
      <div className="flex flex-wrap gap-2">
        <Button
          onClick={() =>
            onChange([
              ...features,
              {
                id: uniqueId(
                  "feature",
                  features.map((feature) => feature.id),
                ),
                name: frenchText(""),
                level: minLevel,
                effects: [],
                choices: [],
              },
            ])
          }
        >
          {t("Ajouter une capacité")}
        </Button>
        {!picking && (
          <Button onClick={() => setPicking(true)}>{t("Reprendre une capacité existante")}</Button>
        )}
      </div>
      {picking && <ExistingFeaturePicker onClose={() => setPicking(false)} onPick={addCopy} />}
    </div>
  );
}

/** Les problèmes d'une liste de capacités, à afficher avant l'enregistrement. */
export function featureProblems(features: readonly Feature[]): string[] {
  return features.flatMap((feature, index) => {
    const label = localize(feature.name) || t("Capacité {0}", [index + 1]);
    const problems: string[] = [];
    if (!localize(feature.name).trim())
      problems.push(t("Capacité {0} : donnez-lui un nom.", [index + 1]));
    problems.push(...effectProblems(feature.effects).map((problem) => `${label} : ${problem}`));
    for (const choice of feature.choices) {
      const effectsInOptions = (choice.features ?? []).flatMap((option) =>
        effectProblems(option.effects),
      );
      problems.push(...effectsInOptions.map((problem) => `${label} : ${problem}`));
      if (choice.features?.some((option) => !localize(option.name).trim())) {
        problems.push(`${label} : chaque option doit avoir un nom.`);
      }
      if (choice.options && choice.options.length === 0 && !choice.features) {
        problems.push(t("{0} : un choix n'a aucune option.", [label]));
      }
      if (choice.features && choice.features.length === 0) {
        problems.push(t("{0} : un choix à options n'a aucune option.", [label]));
      }
    }
    return problems;
  });
}
