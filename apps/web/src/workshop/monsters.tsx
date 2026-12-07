/**
 * Monstres : affichage du bloc de statistiques et éditeur.
 *
 * Les distances s'affichent et se saisissent dans l'unité de la langue
 * (mètres en français, pieds en anglais) ; le contenu les garde en pieds.
 */
import { type ReactNode } from "react";
import {
  ABILITIES,
  abilityModifier,
  CHALLENGE_XP,
  monsterProficiency,
  SKILL_ABILITIES,
  SKILLS,
  type Ability,
  type EntryOf,
  type MonsterAction,
  type Skill,
} from "@polymorphe/dnd5e";
import { ABILITY_NAMES, DAMAGE_TYPES, humanize, localize, signed, SKILL_NAMES } from "../i18n.ts";
import { Button, Select } from "../ui.tsx";
import { frenchText } from "./editors.tsx";
import { LOCALE, t } from "../translate.ts";
import { distance, distanceFromInput, distanceValue, DISTANCE_STEP } from "../units.ts";

export type MonsterData = EntryOf<"monster">["data"];

export const MONSTER_SIZES: Record<MonsterData["size"], string> = {
  tiny: t("Très petite"),
  small: t("Petite"),
  medium: t("Moyenne"),
  large: t("Grande"),
  huge: t("Très grande"),
  gargantuan: t("Gigantesque"),
};

export const CREATURE_TYPES: Record<string, string> = {
  aberration: t("Aberration"),
  beast: t("Bête"),
  celestial: t("Céleste"),
  construct: t("Créature artificielle"),
  dragon: t("Dragon"),
  elemental: t("Élémentaire"),
  fey: t("Fée"),
  fiend: t("Fiélon"),
  giant: t("Géant"),
  humanoid: t("Humanoïde"),
  monstrosity: t("Créature monstrueuse"),
  ooze: t("Vase"),
  plant: t("Plante"),
  undead: t("Mort-vivant"),
};

export const CONDITIONS: Record<string, string> = {
  blinded: t("aveuglé"),
  charmed: t("charmé"),
  deafened: "assourdi",
  exhaustion: t("épuisement"),
  frightened: t("effrayé"),
  grappled: t("agrippé"),
  incapacitated: t("neutralisé"),
  invisible: "invisible",
  paralyzed: t("paralysé"),
  petrified: t("pétrifié"),
  poisoned: t("empoisonné"),
  prone: t("à terre"),
  restrained: t("entravé"),
  stunned: t("étourdi"),
  unconscious: "inconscient",
};

const SPEEDS = [
  { key: "walk", label: t("au sol") },
  { key: "fly", label: t("en vol") },
  { key: "swim", label: t("à la nage") },
  { key: "climb", label: t("en escalade") },
  { key: "burrow", label: t("en creusant") },
] as const;

const SENSES = [
  { key: "darkvision", label: t("vision dans le noir") },
  { key: "blindsight", label: t("vision aveugle") },
  { key: "tremorsense", label: t("perception des vibrations") },
  { key: "truesight", label: t("vision véritable") },
] as const;

const SECTIONS = [
  { key: "traits", label: t("Capacités") },
  { key: "actions", label: t("Actions") },
  { key: "bonusActions", label: t("Actions bonus") },
  { key: "reactions", label: t("Réactions") },
  { key: "legendaryActions", label: t("Actions légendaires") },
] as const;

/** Traduit un élément d'une liste (dégât, état) s'il est connu, sinon le garde tel quel. */
const translate = (value: string) => DAMAGE_TYPES[value] ?? CONDITIONS[value] ?? value;

// ─── Bloc de statistiques ────────────────────────────────────────────────────

/** Une ligne « intitulé : valeur » du bloc, masquée si la valeur est vide. */
function Line({ label, children }: { label: string; children: ReactNode }) {
  if (!children) return null;
  return (
    <p>
      <span className="font-semibold">{label}</span> {children}
    </p>
  );
}

export function StatBlock({ data }: { data: MonsterData }) {
  const proficiency = monsterProficiency(data.challenge);
  const speeds = SPEEDS.flatMap(({ key, label }) => {
    const value = data.speed[key];
    if (!value) return [];
    return [
      `${distance(value)}${key === "walk" ? "" : ` ${label}`}${key === "fly" && data.speed.hover ? t(" (stationnaire)") : ""}`,
    ];
  });
  const senses = [
    ...SENSES.flatMap(({ key, label }) =>
      data.senses[key] ? [`${label} ${distance(data.senses[key]!)}`] : [],
    ),
    t("Perception passive {0}", [data.senses.passivePerception]),
  ];
  const saves = ABILITIES.flatMap((ability) =>
    data.saves[ability] !== undefined
      ? [`${ABILITY_NAMES[ability]} ${signed(data.saves[ability]!)}`]
      : [],
  );
  const skills = Object.entries(data.skills).map(
    ([skill, bonus]) => `${SKILL_NAMES[skill as Skill] ?? humanize(skill)} ${signed(bonus)}`,
  );

  return (
    <div className="flex flex-col gap-2 text-sm">
      <p className="text-ink-soft italic">
        {t("{0}{1} de taille {2}", [
          CREATURE_TYPES[data.creatureType] ?? humanize(data.creatureType),
          data.subtype ? ` (${data.subtype})` : "",
          MONSTER_SIZES[data.size].toLowerCase(),
        ])}
        {data.alignment && `, ${data.alignment}`}
      </p>
      <div className="border-y border-line-strong py-2">
        <Line label={t("Classe d'armure")}>
          {data.armorClass.value}
          {data.armorClass.note && ` (${data.armorClass.note})`}
        </Line>
        <Line label={t("Points de vie")}>
          {data.hitPoints.average}
          {data.hitPoints.dice && ` (${data.hitPoints.dice})`}
        </Line>
        <Line label={t("Vitesse")}>{speeds.join(", ") || "0 m"}</Line>
      </div>
      <div className="grid grid-cols-6 gap-1 border-b border-line-strong pb-2 text-center">
        {ABILITIES.map((ability) => (
          <div key={ability}>
            <p className="text-xs font-semibold">
              {ABILITY_NAMES[ability].slice(0, 3).toUpperCase()}
            </p>
            <p>
              {data.abilities[ability]} ({signed(abilityModifier(data.abilities[ability]))})
            </p>
          </div>
        ))}
      </div>
      <div className="border-b border-line-strong pb-2">
        <Line label={t("Jets de sauvegarde")}>{saves.join(", ")}</Line>
        <Line label={t("Compétences")}>{skills.join(", ")}</Line>
        <Line label={t("Vulnérabilités")}>
          {data.damageVulnerabilities.map(translate).join(", ")}
        </Line>
        <Line label={t("Résistances")}>{data.damageResistances.map(translate).join(", ")}</Line>
        <Line label={t("Immunités")}>{data.damageImmunities.map(translate).join(", ")}</Line>
        <Line label={t("Immunités aux états")}>
          {data.conditionImmunities.map(translate).join(", ")}
        </Line>
        <Line label={t("Sens")}>{senses.join(", ")}</Line>
        <Line label={t("Langues")}>{data.languages || "—"}</Line>
        <Line label={t("Puissance")}>
          {data.challenge} ({data.xp.toLocaleString(LOCALE)} {t("PX) · bonus de maîtrise")}{" "}
          {signed(proficiency)}
        </Line>
      </div>
      {SECTIONS.map(({ key, label }) =>
        data[key].length === 0 ? null : (
          <div key={key}>
            {key !== "traits" && (
              <p className="mb-1 border-b border-line-strong font-semibold">{label}</p>
            )}
            {data[key].map((action, index) => (
              <p key={index} className="mb-1 whitespace-pre-line">
                <span className="font-semibold italic">{localize(action.name)}.</span>{" "}
                {localize(action.description)}
              </p>
            ))}
          </div>
        ),
      )}
      {data.description && (
        <p className="mt-2 whitespace-pre-line text-ink-soft">{localize(data.description)}</p>
      )}
    </div>
  );
}

// ─── Éditeur ─────────────────────────────────────────────────────────────────

/** Données d'un monstre neuf : une créature humanoïde sans particularité. */
export function blankMonster(): MonsterData {
  return {
    size: "medium",
    creatureType: "humanoid",
    alignment: "",
    armorClass: { value: 10 },
    hitPoints: { average: 10, dice: "3d6" },
    speed: { walk: 30, hover: false },
    abilities: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 },
    saves: {},
    skills: {},
    damageVulnerabilities: [],
    damageResistances: [],
    damageImmunities: [],
    conditionImmunities: [],
    senses: { passivePerception: 10 },
    languages: "",
    challenge: "1/4",
    xp: 50,
    traits: [],
    actions: [],
    bonusActions: [],
    reactions: [],
    legendaryActions: [],
  };
}

const field = "rounded-field border border-line-strong px-2 py-1 text-sm";

/** Champ numérique ; vide donne `undefined`. */
function NumberInput({
  value,
  onChange,
  label,
  step = 1,
  className = "w-20",
}: {
  value: number | undefined;
  onChange(value: number | undefined): void;
  label: string;
  step?: number;
  className?: string;
}) {
  return (
    <input
      type="number"
      aria-label={label}
      step={step}
      className={`${field} ${className} text-right`}
      value={value ?? ""}
      onChange={(event) =>
        onChange(event.target.value === "" ? undefined : Number(event.target.value))
      }
    />
  );
}

/** Une liste séparée par des virgules, éditée comme un texte. */
function ListInput({
  value,
  onChange,
  label,
  placeholder,
}: {
  value: readonly string[];
  onChange(value: string[]): void;
  label: string;
  placeholder: string;
}) {
  return (
    <label className="flex flex-wrap items-center gap-2 text-sm">
      <span className="w-40 text-ink-soft">{label}</span>
      <input
        aria-label={label}
        placeholder={placeholder}
        className={`${field} min-w-48 flex-1`}
        value={value.map(translate).join(", ")}
        onChange={(event) =>
          onChange(
            event.target.value
              .split(",")
              .map((item) => item.trim())
              .filter(Boolean)
              // Un nom français connu est rangé sous son identifiant (feu → fire).
              .map(
                (item) =>
                  Object.entries({ ...DAMAGE_TYPES, ...CONDITIONS }).find(
                    ([, french]) => french.toLowerCase() === item.toLowerCase(),
                  )?.[0] ?? item,
              ),
          )
        }
      />
    </label>
  );
}

/** Liste d'actions ou de capacités : nom, texte, attaque éventuelle. */
function ActionList({
  actions,
  onChange,
  label,
}: {
  actions: readonly MonsterAction[];
  onChange(actions: MonsterAction[]): void;
  label: string;
}) {
  const update = (index: number, changes: Partial<MonsterAction>) =>
    onChange(
      actions.map((action, position) => (position === index ? { ...action, ...changes } : action)),
    );
  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm font-medium">{label}</p>
      {actions.map((action, index) => (
        <div key={index} className="flex flex-col gap-1 rounded-field border border-line p-2">
          <div className="flex gap-2">
            <input
              aria-label={t("Nom")}
              placeholder={t("Nom : Cimeterre")}
              className={`${field} flex-1 font-medium`}
              value={localize(action.name)}
              onChange={(event) => update(index, { name: frenchText(event.target.value) })}
            />
            <Button
              variant="ghost"
              onClick={() => onChange(actions.filter((_, position) => position !== index))}
            >
              {t("Retirer")}
            </Button>
          </div>
          <textarea
            aria-label={t("Texte")}
            rows={2}
            placeholder={t("Attaque d'arme au corps à corps : +4 au toucher, allonge 1,5 m…")}
            className={`${field} w-full`}
            value={localize(action.description)}
            onChange={(event) => update(index, { description: frenchText(event.target.value) })}
          />
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <label className="flex items-center gap-1">
              <input
                type="checkbox"
                checked={Boolean(action.attack)}
                onChange={(event) =>
                  update(index, {
                    attack: event.target.checked ? { bonus: 0, damage: [] } : undefined,
                  })
                }
              />
              {t("Attaque")}
            </label>
            {action.attack && (
              <>
                <span className="text-ink-soft">{t("au toucher")}</span>
                <NumberInput
                  label={t("Bonus au toucher")}
                  className="w-16"
                  value={action.attack.bonus}
                  onChange={(bonus) =>
                    update(index, { attack: { ...action.attack!, bonus: bonus ?? 0 } })
                  }
                />
                {action.attack.damage.map((damage, damageIndex) => (
                  <span key={damageIndex} className="flex items-center gap-1">
                    <input
                      aria-label={t("Dés de dégâts")}
                      placeholder="1d6+2"
                      className={`${field} w-24`}
                      value={damage.dice}
                      onChange={(event) =>
                        update(index, {
                          attack: {
                            ...action.attack!,
                            damage: action.attack!.damage.map((part, position) =>
                              position === damageIndex
                                ? { ...part, dice: event.target.value.trim() }
                                : part,
                            ),
                          },
                        })
                      }
                    />
                    <Select
                      aria-label={t("Type de dégâts")}
                      value={damage.type}
                      onChange={(type) =>
                        update(index, {
                          attack: {
                            ...action.attack!,
                            damage: action.attack!.damage.map((part, position) =>
                              position === damageIndex ? { ...part, type } : part,
                            ),
                          },
                        })
                      }
                      options={Object.entries(DAMAGE_TYPES).map(([value, text]) => ({
                        value,
                        label: text,
                      }))}
                    />
                  </span>
                ))}
                <Button
                  variant="ghost"
                  onClick={() =>
                    update(index, {
                      attack: {
                        ...action.attack!,
                        damage: [...action.attack!.damage, { dice: "1d6", type: "slashing" }],
                      },
                    })
                  }
                >
                  {t("+ dégâts")}
                </Button>
              </>
            )}
          </div>
        </div>
      ))}
      <Button
        className="self-start"
        onClick={() =>
          onChange([...actions, { name: frenchText(""), description: frenchText("") }])
        }
      >
        {t("Ajouter")}
      </Button>
    </div>
  );
}

const CHALLENGES = Object.keys(CHALLENGE_XP);

export function MonsterEditor({
  data,
  onChange,
}: {
  data: MonsterData;
  onChange(data: MonsterData): void;
}) {
  const set = (changes: Partial<MonsterData>) => onChange({ ...data, ...changes });
  const proficiency = monsterProficiency(data.challenge);
  const modifier = (ability: Ability) => abilityModifier(data.abilities[ability]);

  return (
    <div className="flex flex-col gap-4 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <Select
          aria-label={t("Taille")}
          value={data.size}
          onChange={(size) => set({ size: size as MonsterData["size"] })}
          options={Object.entries(MONSTER_SIZES).map(([value, label]) => ({ value, label }))}
        />
        <Select
          aria-label={t("Type de créature")}
          value={data.creatureType}
          onChange={(creatureType) => set({ creatureType })}
          options={[
            ...Object.entries(CREATURE_TYPES).map(([value, label]) => ({ value, label })),
            // Un type inconnu (venu d'un monstre dupliqué) reste sélectionnable.
            ...(CREATURE_TYPES[data.creatureType]
              ? []
              : [{ value: data.creatureType, label: humanize(data.creatureType) }]),
          ]}
        />
        <input
          aria-label={t("Sous-type")}
          placeholder={t("sous-type : gobelinoïde")}
          className={`${field} w-44`}
          value={data.subtype ?? ""}
          onChange={(event) => set({ subtype: event.target.value || undefined })}
        />
        <input
          aria-label={t("Alignement")}
          placeholder="alignement : neutre mauvais"
          className={`${field} w-48`}
          value={data.alignment}
          onChange={(event) => set({ alignment: event.target.value })}
        />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <span className="w-40 text-ink-soft">{t("Classe d'armure")}</span>
        <NumberInput
          label={t("Classe d'armure")}
          className="w-16"
          value={data.armorClass.value}
          onChange={(value) => set({ armorClass: { ...data.armorClass, value: value ?? 10 } })}
        />
        <input
          aria-label={t("Origine de la CA")}
          placeholder={t("armure naturelle")}
          className={`${field} w-56`}
          value={data.armorClass.note ?? ""}
          onChange={(event) =>
            set({ armorClass: { ...data.armorClass, note: event.target.value || undefined } })
          }
        />
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <span className="w-40 text-ink-soft">{t("Points de vie")}</span>
        <NumberInput
          label={t("Points de vie moyens")}
          className="w-16"
          value={data.hitPoints.average}
          onChange={(average) => set({ hitPoints: { ...data.hitPoints, average: average ?? 1 } })}
        />
        <input
          aria-label={t("Dés de vie")}
          placeholder="2d6"
          className={`${field} w-32`}
          value={data.hitPoints.dice ?? ""}
          onChange={(event) =>
            set({ hitPoints: { ...data.hitPoints, dice: event.target.value.trim() || undefined } })
          }
        />
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <span className="w-40 text-ink-soft">{t("Vitesse (m)")}</span>
        {SPEEDS.map(({ key, label }) => (
          <label key={key} className="flex items-center gap-1">
            <NumberInput
              label={t("Vitesse {0}", [label])}
              step={DISTANCE_STEP}
              className="w-16"
              value={data.speed[key] === undefined ? undefined : distanceValue(data.speed[key]!)}
              onChange={(value) =>
                set({
                  speed: {
                    ...data.speed,
                    [key]:
                      value === undefined
                        ? key === "walk"
                          ? 0
                          : undefined
                        : distanceFromInput(value),
                  },
                })
              }
            />
            {label}
          </label>
        ))}
        <label className="flex items-center gap-1">
          <input
            type="checkbox"
            checked={data.speed.hover}
            onChange={(event) => set({ speed: { ...data.speed, hover: event.target.checked } })}
          />
          {t("stationnaire")}
        </label>
      </div>

      <div>
        <p className="mb-1 font-medium">{t("Caractéristiques et sauvegardes")}</p>
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
          {ABILITIES.map((ability) => {
            const save = data.saves[ability];
            return (
              <div
                key={ability}
                className="flex flex-col items-center gap-1 rounded-field bg-surface-2 p-2"
              >
                <span className="text-xs font-semibold">{ABILITY_NAMES[ability]}</span>
                <NumberInput
                  label={ABILITY_NAMES[ability]}
                  className="w-16"
                  value={data.abilities[ability]}
                  onChange={(value) =>
                    set({
                      abilities: {
                        ...data.abilities,
                        [ability]: Math.min(Math.max(value ?? 10, 1), 30),
                      },
                    })
                  }
                />
                <span className="text-xs text-muted">{signed(modifier(ability))}</span>
                <label className="flex items-center gap-1 text-xs">
                  <input
                    type="checkbox"
                    checked={save !== undefined}
                    onChange={(event) => {
                      const saves = { ...data.saves };
                      // Une sauvegarde maîtrisée vaut modificateur + bonus de maîtrise.
                      if (event.target.checked) saves[ability] = modifier(ability) + proficiency;
                      else delete saves[ability];
                      set({ saves });
                    }}
                  />
                  {t("sauv.")} {save !== undefined && signed(save)}
                </label>
              </div>
            );
          })}
        </div>
      </div>

      <div>
        <p className="mb-1 font-medium">{t("Compétences maîtrisées")}</p>
        <div className="flex flex-wrap gap-x-3 gap-y-1">
          {SKILLS.map((skill) => {
            const bonus = data.skills[skill];
            return (
              <label key={skill} className="flex items-center gap-1">
                <input
                  type="checkbox"
                  checked={bonus !== undefined}
                  onChange={(event) => {
                    const skills = { ...data.skills };
                    if (event.target.checked) {
                      skills[skill] = modifier(SKILL_ABILITIES[skill]) + proficiency;
                    } else delete skills[skill];
                    set({ skills });
                  }}
                />
                {SKILL_NAMES[skill]} {bonus !== undefined && signed(bonus)}
              </label>
            );
          })}
        </div>
        <p className="mt-1 text-xs text-muted">
          {t("Cocher une sauvegarde ou une compétence calcule son bonus (modificateur + maîtrise")}{" "}
          {signed(proficiency)}).
        </p>
      </div>

      <ListInput
        label={t("Vulnérabilités")}
        placeholder={t("feu, froid")}
        value={data.damageVulnerabilities}
        onChange={(damageVulnerabilities) => set({ damageVulnerabilities })}
      />
      <ListInput
        label={t("Résistances")}
        placeholder={t("poison, tonnerre")}
        value={data.damageResistances}
        onChange={(damageResistances) => set({ damageResistances })}
      />
      <ListInput
        label={t("Immunités")}
        placeholder={t("nécrotique")}
        value={data.damageImmunities}
        onChange={(damageImmunities) => set({ damageImmunities })}
      />
      <ListInput
        label={t("Immunités aux états")}
        placeholder={t("charmé, empoisonné")}
        value={data.conditionImmunities}
        onChange={(conditionImmunities) => set({ conditionImmunities })}
      />

      <div className="flex flex-wrap items-center gap-2">
        <span className="w-40 text-ink-soft">{t("Sens (m)")}</span>
        {SENSES.map(({ key, label }) => (
          <label key={key} className="flex items-center gap-1">
            <NumberInput
              label={label}
              step={DISTANCE_STEP}
              className="w-16"
              value={data.senses[key] === undefined ? undefined : distanceValue(data.senses[key]!)}
              onChange={(value) =>
                set({
                  senses: {
                    ...data.senses,
                    [key]: value === undefined ? undefined : distanceFromInput(value),
                  },
                })
              }
            />
            {label}
          </label>
        ))}
        <label className="flex items-center gap-1">
          {t("perception passive")}
          <NumberInput
            label={t("Perception passive")}
            className="w-16"
            value={data.senses.passivePerception}
            onChange={(value) =>
              set({ senses: { ...data.senses, passivePerception: value ?? 10 } })
            }
          />
        </label>
      </div>
      <label className="flex flex-wrap items-center gap-2">
        <span className="w-40 text-ink-soft">{t("Langues")}</span>
        <input
          aria-label={t("Langues")}
          placeholder={t("commun, gobelin")}
          className={`${field} min-w-48 flex-1`}
          value={data.languages}
          onChange={(event) => set({ languages: event.target.value })}
        />
      </label>
      <div className="flex flex-wrap items-center gap-2">
        <span className="w-40 text-ink-soft">{t("Facteur de puissance")}</span>
        <Select
          aria-label={t("Facteur de puissance")}
          value={data.challenge}
          // Les PX suivent la table du facteur de puissance.
          onChange={(challenge) => set({ challenge, xp: CHALLENGE_XP[challenge] ?? data.xp })}
          options={CHALLENGES.map((value) => ({ value, label: value }))}
        />
        <NumberInput
          label={t("Points d'expérience")}
          value={data.xp}
          onChange={(xp) => set({ xp: xp ?? 0 })}
        />
        {t("PX")}
      </div>

      {SECTIONS.map(({ key, label }) => (
        <ActionList
          key={key}
          label={label}
          actions={data[key]}
          onChange={(actions) => set({ [key]: actions })}
        />
      ))}

      <label className="flex flex-col gap-1">
        <span className="text-ink-soft">{t("Description et histoire")}</span>
        <textarea
          aria-label={t("Description du PNJ/monstre")}
          rows={3}
          className={`${field} w-full`}
          value={localize(data.description)}
          onChange={(event) =>
            set({ description: event.target.value ? frenchText(event.target.value) : undefined })
          }
        />
      </label>
    </div>
  );
}

/** Les problèmes d'un monstre, à afficher avant l'enregistrement. */
export function monsterProblems(data: MonsterData): string[] {
  const problems: string[] = [];
  if (!(data.hitPoints.average > 0)) problems.push(t("Les points de vie doivent être positifs."));
  for (const { key, label } of SECTIONS) {
    if (data[key].some((action) => !localize(action.name).trim())) {
      problems.push(t("{0} : chaque élément doit avoir un nom.", [label]));
    }
  }
  return problems;
}
