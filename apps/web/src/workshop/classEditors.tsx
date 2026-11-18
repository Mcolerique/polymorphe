/**
 * Éditeurs des classes et sous-classes D&D 5e, et leur affichage.
 *
 * Une classe : dé de vie, magie, niveau du choix de sous-classe, prérequis de
 * multiclassage et aptitudes par niveau de classe. Les maîtrises de départ
 * sont des aptitudes de niveau 1 réservées à la première classe, celles du
 * multiclassage des aptitudes réservées au multiclassage, comme dans le SRD.
 */
import {
  ABILITIES,
  CASTER_PROGRESSIONS,
  type Ability,
  type CasterProgression,
  type EntryOf,
} from "@polymorphe/dnd5e";
import { ABILITY_NAMES, localize } from "../i18n.ts";
import { Button, Select } from "../ui.tsx";
import { field, frenchText, Row, TextArea } from "./editors.tsx";
import { FeaturesEditor } from "./FeaturesEditor.tsx";

export type ClassData = EntryOf<"class">["data"];
/** Ce qu'une sous-classe hérite de sa classe parente. */
export type ParentClass = Pick<ClassData, "subclassLevel" | "spellcasting">;
export type SubclassData = EntryOf<"subclass">["data"];
type Spellcasting = NonNullable<ClassData["spellcasting"]>;
type Prerequisites = ClassData["multiclassPrerequisites"];

export const PROGRESSION_NAMES: Record<CasterProgression, string> = {
  full: "Lanceur complet (barde, clerc, magicien…)",
  half: "Demi-lanceur (paladin, rôdeur)",
  third: "Tiers de lanceur (chevalier occulte, escroc arcanique)",
  pact: "Magie de pacte (occultiste)",
};

const HIT_DICE = [6, 8, 10, 12];

/** Une classe neuve : les deux aptitudes de maîtrises que toute classe a. */
export function blankClass(): ClassData {
  return {
    hitDie: 8,
    subclassLevel: 3,
    multiclassPrerequisites: [],
    features: [
      {
        id: "starting-proficiencies",
        name: frenchText("Maîtrises"),
        description: frenchText(
          "Maîtrises de départ : armures, armes, outils, jets de sauvegarde et compétences.",
        ),
        level: 1,
        only: "starting",
        effects: [],
        choices: [],
      },
      {
        id: "multiclass-proficiencies",
        // L'affichage précise déjà « (multiclassage) ».
        name: frenchText("Maîtrises"),
        level: 1,
        only: "multiclass",
        effects: [],
        choices: [],
      },
    ],
  };
}

export function blankSubclass(): SubclassData {
  return { classId: "", features: [] };
}

/** Choix de la magie : aucune, ou une caractéristique et une progression. */
function SpellcastingField({
  value,
  onChange,
}: {
  value: Spellcasting | undefined;
  onChange(value: Spellcasting | undefined): void;
}) {
  return (
    <Row label="Magie">
      <Select
        aria-label="Progression de lanceur de sorts"
        placeholder="Pas de sorts"
        value={value?.progression ?? ""}
        onChange={(progression) =>
          onChange(
            progression
              ? {
                  ability: value?.ability ?? "int",
                  progression: progression as CasterProgression,
                }
              : undefined,
          )
        }
        options={CASTER_PROGRESSIONS.map((progression) => ({
          value: progression,
          label: PROGRESSION_NAMES[progression],
        }))}
      />
      {value && (
        <Select
          aria-label="Caractéristique d'incantation"
          value={value.ability}
          onChange={(ability) => onChange({ ...value, ability: ability as Ability })}
          options={ABILITIES.map((ability) => ({ value: ability, label: ABILITY_NAMES[ability] }))}
        />
      )}
    </Row>
  );
}

/**
 * Prérequis de caractéristiques (multiclassage, dons) : chaque ligne doit être
 * remplie, et une ligne l'est si l'une de ses conditions est atteinte
 * (« Force 13 ou Dextérité 13 »).
 */
export function PrerequisitesField({
  value,
  onChange,
  label = "Prérequis de multiclassage",
}: {
  value: Prerequisites;
  onChange(value: Prerequisites): void;
  label?: string;
}) {
  const setGroup = (index: number, group: Prerequisites[number]) =>
    onChange(
      group.length === 0
        ? value.filter((_, at) => at !== index)
        : value.map((current, at) => (at === index ? group : current)),
    );
  return (
    <div className="flex flex-col gap-1 text-sm">
      <span className="text-neutral-600">{label}</span>
      {value.length === 0 && <span className="text-xs text-neutral-500">Aucun.</span>}
      {value.map((group, index) => (
        <div key={index} className="flex flex-wrap items-center gap-2">
          {index > 0 && <span className="text-neutral-500">et</span>}
          {group.map((condition, at) => (
            <span key={at} className="flex items-center gap-1">
              {at > 0 && <span className="text-neutral-500">ou</span>}
              <Select
                aria-label="Caractéristique requise"
                value={condition.ability}
                onChange={(ability) =>
                  setGroup(
                    index,
                    group.map((c, i) => (i === at ? { ...c, ability: ability as Ability } : c)),
                  )
                }
                options={ABILITIES.map((ability) => ({
                  value: ability,
                  label: ABILITY_NAMES[ability],
                }))}
              />
              <input
                type="number"
                aria-label="Score minimum"
                className={`${field} w-16 text-right`}
                value={condition.minimum}
                onChange={(event) =>
                  setGroup(
                    index,
                    group.map((c, i) =>
                      i === at ? { ...c, minimum: Number(event.target.value) || 0 } : c,
                    ),
                  )
                }
              />
              <Button
                variant="ghost"
                className="px-1 py-0 text-xs"
                aria-label="Retirer cette condition"
                onClick={() =>
                  setGroup(
                    index,
                    group.filter((_, i) => i !== at),
                  )
                }
              >
                ×
              </Button>
            </span>
          ))}
          <Button
            variant="ghost"
            className="py-0 text-xs"
            onClick={() => setGroup(index, [...group, { ability: "dex", minimum: 13 }])}
          >
            + ou
          </Button>
        </div>
      ))}
      <Button
        className="self-start"
        onClick={() => onChange([...value, [{ ability: "str", minimum: 13 }]])}
      >
        Ajouter un prérequis
      </Button>
    </div>
  );
}

export function ClassEditor({
  data,
  onChange,
}: {
  data: ClassData;
  onChange(data: ClassData): void;
}) {
  const set = (changes: Partial<ClassData>) => onChange({ ...data, ...changes });
  return (
    <div className="flex flex-col gap-3">
      <Row label="Dé de vie">
        <Select
          aria-label="Dé de vie"
          value={String(data.hitDie)}
          onChange={(hitDie) => set({ hitDie: Number(hitDie) })}
          options={HIT_DICE.map((faces) => ({ value: String(faces), label: `d${faces}` }))}
        />
      </Row>
      <SpellcastingField
        value={data.spellcasting}
        onChange={(spellcasting) => set({ spellcasting })}
      />
      <Row label="Sous-classe choisie au niveau">
        <input
          type="number"
          min={1}
          max={20}
          aria-label="Niveau du choix de sous-classe"
          placeholder="aucune"
          className={`${field} w-20 text-right`}
          value={data.subclassLevel ?? ""}
          onChange={(event) =>
            set({
              subclassLevel: event.target.value
                ? Math.min(Math.max(Number(event.target.value), 1), 20)
                : undefined,
            })
          }
        />
      </Row>
      <PrerequisitesField
        value={data.multiclassPrerequisites}
        onChange={(multiclassPrerequisites) => set({ multiclassPrerequisites })}
      />
      <p className="text-sm font-medium">Aptitudes de classe</p>
      <p className="text-xs text-neutral-500">
        Le niveau est celui de la classe. Au niveau 1, une aptitude peut être réservée à la première
        classe du personnage (maîtrises de départ) ou au multiclassage. Les sorts se rattachent à la
        classe depuis l'éditeur de sorts.
      </p>
      <FeaturesEditor
        features={data.features}
        levelLabel="Niveau de classe"
        forClass
        onChange={(features) => set({ features })}
      />
    </div>
  );
}

export function SubclassEditor({
  data,
  onChange,
  classes,
  classInfo,
}: {
  data: SubclassData;
  onChange(data: SubclassData): void;
  /** Classes parentes possibles : identifiant et nom. */
  classes: readonly { value: string; label: string }[];
  /** Niveau de sous-classe et magie de chaque classe parente possible. */
  classInfo: Readonly<Record<string, ParentClass>>;
}) {
  const set = (changes: Partial<SubclassData>) => onChange({ ...data, ...changes });
  const parent = classInfo[data.classId];
  // Les aptitudes d'une sous-classe ne s'obtiennent pas avant qu'elle soit choisie.
  const minLevel = parent?.subclassLevel ?? 1;

  /** Change de classe parente : remonte les aptitudes trop basses, retire une magie redondante. */
  const setParent = (classId: string) => {
    const next = classInfo[classId];
    const floor = next?.subclassLevel ?? 1;
    const { spellcasting, ...rest } = data;
    onChange({
      ...rest,
      classId,
      features: data.features.map((feature) =>
        feature.level < floor ? { ...feature, level: floor } : feature,
      ),
      // Sous une classe qui lance déjà des sorts, la sous-classe n'a pas sa propre magie.
      ...(spellcasting && !next?.spellcasting && { spellcasting }),
    });
  };

  return (
    <div className="flex flex-col gap-3">
      <Row label="Classe parente">
        <Select
          aria-label="Classe parente"
          placeholder="Choisir une classe"
          value={data.classId}
          onChange={setParent}
          options={classes}
        />
        {parent?.subclassLevel && (
          <span className="text-xs text-neutral-500">
            sous-classe choisie au niveau {parent.subclassLevel}
          </span>
        )}
      </Row>
      <div className="flex flex-col gap-1 text-sm">
        <span className="text-neutral-600">Description</span>
        <TextArea
          label="Description"
          value={data.description}
          onChange={(description) => set({ description })}
        />
      </div>
      {parent?.spellcasting ? (
        <Row label="Magie">
          <span className="text-sm text-neutral-600">
            Celle de la classe parente : {PROGRESSION_NAMES[parent.spellcasting.progression]},{" "}
            {ABILITY_NAMES[parent.spellcasting.ability]}.
          </span>
        </Row>
      ) : (
        <>
          <SpellcastingField
            value={data.spellcasting}
            onChange={(spellcasting) => set({ spellcasting })}
          />
          {data.classId && (
            <p className="-mt-2 text-xs text-neutral-500">
              La classe parente ne lance pas de sorts : à remplir seulement si la sous-classe en
              donne (comme le chevalier occulte).
            </p>
          )}
        </>
      )}
      <p className="text-sm font-medium">Aptitudes de la sous-classe</p>
      <FeaturesEditor
        features={data.features}
        levelLabel="Niveau de classe"
        minLevel={minLevel}
        onChange={(features) => set({ features })}
      />
    </div>
  );
}

/** Ce qui manque à une classe ou une sous-classe avant l'envoi. */
export function subclassProblems(data: SubclassData): string[] {
  return data.classId ? [] : ["Choisissez la classe parente."];
}

/** Prérequis lisibles : « Force 13 ou Dextérité 13, et Sagesse 13 ». */
export function prerequisitesText(prerequisites: Prerequisites): string {
  return prerequisites
    .map((group) =>
      group
        .map((condition) => `${ABILITY_NAMES[condition.ability]} ${condition.minimum}`)
        .join(" ou "),
    )
    .join(", et ");
}

/** Liste lisible des aptitudes, par niveau. */
function FeatureList({ features }: { features: ClassData["features"] }) {
  const sorted = [...features].sort((a, b) => a.level - b.level);
  return (
    <ul className="mt-2 flex flex-col gap-2 text-sm">
      {sorted.map((feature) => (
        <li key={feature.id}>
          <span className="text-xs text-neutral-500">Niveau {feature.level} · </span>
          <span className="font-medium">{localize(feature.name)}</span>
          {feature.only && (
            <span className="text-xs text-neutral-500">
              {" "}
              ({feature.only === "starting" ? "première classe" : "multiclassage"})
            </span>
          )}
          {feature.description && (
            <p className="whitespace-pre-line text-neutral-700">{localize(feature.description)}</p>
          )}
        </li>
      ))}
    </ul>
  );
}

export function ClassDetails({ data }: { data: ClassData }) {
  return (
    <>
      <p className="text-sm text-neutral-600">
        Dé de vie d{data.hitDie}
        {data.spellcasting &&
          ` · ${PROGRESSION_NAMES[data.spellcasting.progression]}, ${ABILITY_NAMES[data.spellcasting.ability]}`}
        {data.subclassLevel && ` · sous-classe au niveau ${data.subclassLevel}`}
      </p>
      {data.multiclassPrerequisites.length > 0 && (
        <p className="text-sm text-neutral-600">
          Multiclassage : {prerequisitesText(data.multiclassPrerequisites)}
        </p>
      )}
      <FeatureList features={data.features} />
    </>
  );
}

export function SubclassDetails({ data, className }: { data: SubclassData; className: string }) {
  return (
    <>
      <p className="text-sm text-neutral-600">
        Sous-classe de : {className}
        {data.spellcasting &&
          ` · ${PROGRESSION_NAMES[data.spellcasting.progression]}, ${ABILITY_NAMES[data.spellcasting.ability]}`}
      </p>
      {data.description && (
        <p className="mt-2 text-sm whitespace-pre-line text-neutral-700">
          {localize(data.description)}
        </p>
      )}
      <FeatureList features={data.features} />
    </>
  );
}
