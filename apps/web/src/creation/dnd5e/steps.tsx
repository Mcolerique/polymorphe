/**
 * Étapes de l'assistant de création D&D 5e. Chacune lit et modifie le
 * brouillon par le contexte de la fiche (`useSheet`), ce qui permet de
 * réutiliser les composants de la fiche (choix, sorts, inventaire).
 */
import { createContext, useContext } from "react";
import {
  ABILITIES,
  spellsToLearn,
  type Ability,
  type Dnd5eCharacter,
  type Dnd5eContentEntry,
  type EntryOf,
  type Feature,
  type OfferedChoice,
} from "@polymorphe/dnd5e";
import { ABILITY_NAMES, localize, signed, SKILL_NAMES } from "../../i18n.ts";
import { Button, CommitInput, CommitNumber, SectionTitle, Select } from "../../ui.tsx";
import { ChoiceList } from "../../sheet/choices.tsx";
import { useSheet } from "../../sheet/context.ts";
import { entryName } from "../../sheet/labels.ts";
import { FeatureLine } from "../../sheet/FeatureLine.tsx";
import { featureSummary, mergeChosenOptions } from "../../sheet/featureSummary.ts";
import { classSpellcasting, SpellChoice } from "../../sheet/SpellChoice.tsx";
import { ProficiencySummary } from "../../sheet/tabs/FeaturesTab.tsx";
import { NotesTab } from "../../sheet/tabs/NotesTab.tsx";
import { ChoiceCard, PickerLayout } from "../CreationWizard.tsx";
import { isProficiencyChoice, POINT_BUDGET, pointsSpent, STANDARD_ARRAY } from "./rules.ts";
import { PROGRESSION_NAMES } from "../../workshop/classEditors.tsx";
import { SIZES } from "../../workshop/raceEditors.tsx";
import { t } from "../../translate.ts";

// ─── Outils communs ──────────────────────────────────────────────────────────

/** Remplacement du brouillon entier, pour les changements qui touchent plusieurs champs. */
export const ReplaceContext = createContext<((character: Dnd5eCharacter) => void) | null>(null);

/** Le contexte de la fiche, plus le remplacement du brouillon. */
function useCreationSheet() {
  const sheet = useSheet();
  const replace = useContext(ReplaceContext);
  if (!replace) throw new Error("useCreationSheet doit être utilisé dans l'assistant de création");
  return { ...sheet, replace };
}

/** Applique la réponse à un choix sur le brouillon. */
function useChoiceDispatch() {
  const { dispatch } = useSheet();
  return (offered: OfferedChoice, values: string[]) =>
    dispatch({ type: "setChoice", owner: offered.owner, choiceId: offered.key, values });
}

/** Entrées d'un type, triées par nom. */
function useEntries<Type extends Dnd5eContentEntry["type"]>(
  type: Type,
  filter: (entry: EntryOf<Type>) => boolean = () => true,
): EntryOf<Type>[] {
  const { entries } = useSheet();
  return entries
    .filter(
      (entry): entry is EntryOf<Type> => entry.type === type && filter(entry as EntryOf<Type>),
    )
    .sort((a, b) => localize(a.name).localeCompare(localize(b.name), "fr"));
}

/** Référence vers la révision courante d'une entrée. */
function refTo(entry: Dnd5eContentEntry) {
  return { id: entry.id, revision: entry.revision };
}

/** Liste lisible de capacités, avec leur description dépliable. */
function FeatureList({
  features,
  levelLabel,
}: {
  features: readonly Feature[];
  /** Préfixe du niveau (« Niveau ») ; absent, le niveau n'est pas affiché. */
  levelLabel?: string;
}) {
  const { find } = useSheet();
  if (features.length === 0) return null;
  return (
    <ul className="text-sm">
      {features.map((feature) => {
        const title = (
          <>
            {levelLabel && (
              <span className="text-xs text-neutral-500">
                {levelLabel} {feature.level} ·{" "}
              </span>
            )}
            {localize(feature.name)}
          </>
        );
        // Sans texte (contenu importé), on décrit les effets et les choix de la capacité.
        const description = localize(feature.description);
        const summary = description ? [] : featureSummary(feature, find);
        return (
          <li key={feature.id} className="border-b border-neutral-100 py-1 last:border-b-0">
            {description || summary.length > 0 ? (
              <details>
                <summary className="cursor-pointer">{title}</summary>
                <div className="mt-1 pl-4 text-xs whitespace-pre-line text-neutral-600">
                  {description ||
                    summary.map((line) => (
                      <p key={line} className="mb-1 last:mb-0">
                        {line}
                      </p>
                    ))}
                </div>
              </details>
            ) : (
              // Rien à déplier : la capacité n'a ni texte, ni effet, ni choix.
              <span className="pl-4">{title}</span>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** Une description d'entrée, si elle existe. */
function Description({ text }: { text: Parameters<typeof localize>[0] }) {
  const value = localize(text);
  if (!value) return null;
  return <p className="mb-2 text-sm whitespace-pre-line text-neutral-700">{value}</p>;
}

// ─── Race ────────────────────────────────────────────────────────────────────

export function RaceStep() {
  const { character, sheet, dispatch, find } = useSheet();
  const onChoice = useChoiceDispatch();
  const races = useEntries("race");
  const raceId = character.race?.ref.id ?? "";
  const subraces = useEntries("subrace", (entry) => entry.data.raceId === raceId);
  const race = find(raceId);
  const subrace = find(character.subrace?.ref.id ?? "");
  // Choix propres à la race (augmentations, ascendance) ; les maîtrises viennent plus tard.
  const choices = sheet.choices.filter(
    (offered) =>
      (offered.owner.kind === "race" || offered.owner.kind === "subrace") &&
      !isProficiencyChoice(offered),
  );

  return (
    <PickerLayout
      cards={races.map((entry) => (
        <ChoiceCard
          key={entry.id}
          title={localize(entry.name)}
          selected={entry.id === raceId}
          onSelect={() => dispatch({ type: "setRace", ref: refTo(entry) })}
        />
      ))}
      details={
        race?.type === "race" ? (
          <div>
            <h3 className="font-semibold">{localize(race.name)}</h3>
            <p className="mb-2 text-sm text-neutral-600">
              {t("Vitesse")} {Math.round(race.data.speed * 0.3 * 10) / 10} m
              {race.data.size &&
                t(" · taille {0}", [
                  (
                    SIZES.find((size) => size.value === race.data.size)?.label ?? race.data.size
                  ).toLowerCase(),
                ])}
            </p>
            <Description text={race.data.description} />
            <FeatureList features={race.data.features} />
            {subraces.length > 0 && (
              <>
                <SectionTitle>{t("Sous-race")}</SectionTitle>
                <div className="flex flex-wrap gap-2">
                  {subraces.map((entry) => (
                    <ChoiceCard
                      key={entry.id}
                      title={localize(entry.name)}
                      selected={entry.id === subrace?.id}
                      onSelect={() => dispatch({ type: "setSubrace", ref: refTo(entry) })}
                    />
                  ))}
                </div>
                {subrace?.type === "subrace" && (
                  <div className="mt-2">
                    <Description text={subrace.data.description} />
                    <FeatureList features={subrace.data.features} />
                  </div>
                )}
              </>
            )}
            {choices.length > 0 && (
              <>
                <SectionTitle>{t("Choix de la race")}</SectionTitle>
                <ChoiceList choices={choices} onChange={onChoice} />
              </>
            )}
          </div>
        ) : (
          <p className="text-sm text-neutral-500">
            {t("Choisissez une race pour voir ses traits.")}
          </p>
        )
      }
    />
  );
}

// ─── Classe ──────────────────────────────────────────────────────────────────

export function ClassStep({
  classId,
  onSelect,
}: {
  classId: string;
  onSelect(classId: string): void;
}) {
  const { find } = useSheet();
  const classes = useEntries("class");
  const cls = find(classId);

  return (
    <PickerLayout
      cards={classes.map((entry) => (
        <ChoiceCard
          key={entry.id}
          title={localize(entry.name)}
          subtitle={`d${entry.data.hitDie}${entry.data.spellcasting ? t(" · lanceur de sorts") : ""}`}
          selected={entry.id === classId}
          onSelect={() => onSelect(entry.id)}
        />
      ))}
      details={
        cls?.type === "class" ? (
          <div>
            <h3 className="font-semibold">{localize(cls.name)}</h3>
            <p className="mb-2 text-sm text-neutral-600">
              {t("Dé de vie d")}
              {cls.data.hitDie}
              {cls.data.spellcasting &&
                ` · ${PROGRESSION_NAMES[cls.data.spellcasting.progression]}, ${ABILITY_NAMES[cls.data.spellcasting.ability]}`}
              {cls.data.subclassLevel &&
                t(" · sous-classe au niveau {0}", [cls.data.subclassLevel])}
            </p>
            <FeatureList
              // Les maîtrises de multiclassage ne concernent pas une première classe.
              features={[...cls.data.features]
                .filter((feature) => feature.only !== "multiclass")
                .sort((a, b) => a.level - b.level)}
              levelLabel={t("Niveau")}
            />
          </div>
        ) : (
          <p className="text-sm text-neutral-500">
            {t("Choisissez une classe pour voir ses aptitudes.")}
          </p>
        )
      }
    />
  );
}

// ─── Historique ──────────────────────────────────────────────────────────────

export function BackgroundStep() {
  const { character, dispatch, find } = useSheet();
  const backgrounds = useEntries("background");
  const backgroundId = character.background?.ref.id ?? "";
  const background = find(backgroundId);

  return (
    <PickerLayout
      cards={backgrounds.map((entry) => (
        <ChoiceCard
          key={entry.id}
          title={localize(entry.name)}
          selected={entry.id === backgroundId}
          onSelect={() => dispatch({ type: "setBackground", ref: refTo(entry) })}
        />
      ))}
      details={
        background?.type === "background" ? (
          <div>
            <h3 className="font-semibold">{localize(background.name)}</h3>
            <Description text={background.data.description} />
            <FeatureList features={background.data.features} />
          </div>
        ) : (
          <p className="text-sm text-neutral-500">
            {t("Choisissez un historique : ce que faisait le personnage avant l'aventure.")}
          </p>
        )
      }
    />
  );
}

// ─── Niveau et caractéristiques ──────────────────────────────────────────────

/** Méthodes de détermination des caractéristiques. */
export type AbilityMethod = "pointBuy" | "standard" | "manual";

/** Un d6. */
function d6(): number {
  return 1 + Math.floor(Math.random() * 6);
}

/** 4d6 en gardant les trois meilleurs dés. */
function rollAbility(): number {
  const dice = [d6(), d6(), d6(), d6()].sort((a, b) => b - a);
  return dice.slice(0, 3).reduce((sum, die) => sum + die, 0);
}

export function AbilitiesStep({
  classId,
  level,
  onLevel,
  method,
  onMethod,
}: {
  classId: string;
  level: number;
  onLevel(level: number): void;
  method: AbilityMethod;
  onMethod(method: AbilityMethod): void;
}) {
  const { character, sheet, dispatch, replace } = useCreationSheet();
  const scores = character.abilities;
  const spent = pointsSpent(scores);

  /** Change de méthode et remet les scores à son point de départ. */
  const switchMethod = (next: AbilityMethod) => {
    onMethod(next);
    const start =
      next === "pointBuy"
        ? ABILITIES.map(() => 8)
        : next === "standard"
          ? STANDARD_ARRAY
          : ABILITIES.map(() => 10);
    replace({
      ...character,
      abilities: Object.fromEntries(
        ABILITIES.map((ability, index) => [ability, start[index] ?? 10]),
      ) as Record<Ability, number>,
    });
  };

  /** Répartition standard : donner une valeur l'échange avec la caractéristique qui l'avait. */
  const assign = (ability: Ability, value: number) => {
    const holder = ABILITIES.find((other) => scores[other] === value);
    replace({
      ...character,
      abilities: {
        ...scores,
        [ability]: value,
        ...(holder && holder !== ability ? { [holder]: scores[ability] } : {}),
      },
    });
  };

  return (
    <div className="flex flex-col gap-4 text-sm">
      <div>
        <SectionTitle>{t("Niveau de départ")}</SectionTitle>
        <div className="flex flex-wrap items-center gap-2">
          <Select
            aria-label={t("Niveau de départ")}
            value={String(level)}
            onChange={(value) => onLevel(Number(value))}
            options={Array.from({ length: 20 }, (_, index) => ({
              value: String(index + 1),
              label: t("Niveau {0}", [index + 1]),
            }))}
          />
          <span className="text-xs text-neutral-500">
            {classId
              ? t(
                  "Points de vie : maximum du dé au niveau 1, puis la moyenne à chaque niveau (modifiables sur la fiche).",
                )
              : t("Choisissez d'abord une classe.")}
          </span>
        </div>
      </div>

      <div>
        <SectionTitle>{t("Caractéristiques")}</SectionTitle>
        <div role="radiogroup" className="mb-3 flex flex-wrap gap-4">
          {(
            [
              ["pointBuy", t("Achat de points ({0})", [POINT_BUDGET])],
              ["standard", t("Répartition standard")],
              ["manual", t("Saisie libre ou dés")],
            ] as const
          ).map(([value, label]) => (
            <label key={value} className="flex items-center gap-1">
              <input
                type="radio"
                name="ability-method"
                checked={method === value}
                onChange={() => switchMethod(value)}
              />
              {label}
            </label>
          ))}
        </div>
        {method === "pointBuy" && (
          <p className={spent !== undefined && spent > POINT_BUDGET ? "text-amber-800" : ""}>
            {t("Points dépensés :")} {spent ?? "?"} / {POINT_BUDGET}
          </p>
        )}
        {method === "manual" && (
          <Button
            className="mb-2"
            onClick={() =>
              replace({
                ...character,
                abilities: Object.fromEntries(
                  ABILITIES.map((ability) => [ability, rollAbility()]),
                ) as Record<Ability, number>,
              })
            }
          >
            {t("Lancer les dés (4d6, les trois meilleurs)")}
          </Button>
        )}
        <table className="mt-2 w-full max-w-xl">
          <thead>
            <tr className="text-left text-xs text-neutral-500">
              <th className="py-1 font-normal">{t("Caractéristique")}</th>
              <th className="py-1 font-normal">{t("Base")}</th>
              <th className="py-1 text-right font-normal">{t("Race et autres")}</th>
              <th className="py-1 text-right font-normal">{t("Total")}</th>
              <th className="py-1 text-right font-normal">{t("Modificateur")}</th>
            </tr>
          </thead>
          <tbody>
            {ABILITIES.map((ability) => {
              const base = scores[ability];
              const total = sheet.abilities[ability].score.total;
              return (
                <tr key={ability} className="border-t border-neutral-100">
                  <td className="py-1">{ABILITY_NAMES[ability]}</td>
                  <td className="py-1">
                    {method === "pointBuy" && (
                      <span className="flex items-center gap-1">
                        <Button
                          className="px-2 py-0"
                          aria-label={t("Baisser {0}", [ABILITY_NAMES[ability]])}
                          disabled={base <= 8}
                          onClick={() => dispatch({ type: "setAbility", ability, score: base - 1 })}
                        >
                          −
                        </Button>
                        <span className="w-6 text-center tabular-nums">{base}</span>
                        <Button
                          className="px-2 py-0"
                          aria-label={t("Augmenter {0}", [ABILITY_NAMES[ability]])}
                          disabled={base >= 15}
                          onClick={() => dispatch({ type: "setAbility", ability, score: base + 1 })}
                        >
                          +
                        </Button>
                      </span>
                    )}
                    {method === "standard" && (
                      <Select
                        aria-label={t("Valeur de {0}", [ABILITY_NAMES[ability]])}
                        value={String(base)}
                        onChange={(value) => assign(ability, Number(value))}
                        options={STANDARD_ARRAY.map((value) => ({
                          value: String(value),
                          label: String(value),
                        }))}
                      />
                    )}
                    {method === "manual" && (
                      <CommitNumber
                        live
                        aria-label={t("Valeur de {0}", [ABILITY_NAMES[ability]])}
                        min={1}
                        max={30}
                        className="w-16"
                        value={base}
                        onCommit={(score) => dispatch({ type: "setAbility", ability, score })}
                      />
                    )}
                  </td>
                  <td className="py-1 text-right tabular-nums text-neutral-500">
                    {total !== base ? signed(total - base) : "—"}
                  </td>
                  <td className="py-1 text-right font-semibold tabular-nums">{total}</td>
                  <td className="py-1 text-right tabular-nums">
                    {signed(sheet.abilities[ability].modifier)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <p className="mt-2 text-xs text-neutral-500">
          {t(
            "Les augmentations de caractéristiques des niveaux supérieurs se choisissent à l'étape suivante ; elles s'ajoutent alors au total.",
          )}
        </p>
      </div>
    </div>
  );
}

// ─── Capacités de classe ─────────────────────────────────────────────────────

export function ClassFeaturesStep({ classId }: { classId: string }) {
  const { character, sheet, dispatch, find, entries } = useSheet();
  const onChoice = useChoiceDispatch();
  const cls = find(classId);
  if (cls?.type !== "class") {
    return <p className="text-sm text-neutral-500">{t("Choisissez d'abord une classe.")}</p>;
  }
  const subclassLevel = cls.data.subclassLevel;
  const level = character.levels.length;
  const subclassId = character.levels.find((entry) => entry.subclass)?.subclass?.id ?? "";
  const subclasses = entries
    .filter((entry) => entry.type === "subclass" && entry.data.classId === classId)
    .map((entry) => ({ value: entry.id, label: localize(entry.name) }))
    .sort((a, b) => a.label.localeCompare(b.label, "fr"));
  const choices = sheet.choices.filter(
    (offered) => offered.owner.kind === "level" && !isProficiencyChoice(offered),
  );
  // Aptitudes de la classe et de la sous-classe obtenues jusqu'au niveau choisi.
  const gained = mergeChosenOptions(
    sheet.features.filter(
      (feature) =>
        feature.id.startsWith(`${classId}#`) ||
        (subclassId !== "" && feature.id.startsWith(`${subclassId}#`)),
    ),
  );

  return (
    <div className="flex flex-col gap-2 text-sm">
      {subclassLevel && level >= subclassLevel && (
        <div>
          <SectionTitle>{t("Sous-classe")}</SectionTitle>
          <Select
            aria-label={t("Sous-classe")}
            placeholder={t("Choisir une sous-classe")}
            value={subclassId}
            onChange={(id) => {
              const entry = find(id);
              dispatch({
                type: "setSubclass",
                levelIndex: subclassLevel - 1,
                ref: entry ? refTo(entry) : null,
              });
            }}
            options={subclasses}
          />
          <p className="mt-1 text-xs text-neutral-500">
            {localize(cls.name)} {t("choisit sa voie au niveau")} {subclassLevel}.
          </p>
        </div>
      )}

      <SectionTitle>{t("Choix de classe")}</SectionTitle>
      {choices.length === 0 ? (
        <p className="text-neutral-500">{t("Aucun choix à faire pour l'instant.")}</p>
      ) : (
        <ChoiceList choices={choices} onChange={onChoice} />
      )}
      {choices.some((offered) => offered.choice.entryType === "feat") && (
        <p className="text-xs text-neutral-500">
          {t("Si votre MD l'autorise, un don peut remplacer une augmentation de caractéristiques.")}
        </p>
      )}

      <SectionTitle>{t("Aptitudes obtenues")}</SectionTitle>
      <ul>
        {gained.map((feature) => (
          <li key={feature.id} className="border-b border-neutral-100 py-1 last:border-b-0">
            <FeatureLine feature={feature} />
          </li>
        ))}
      </ul>
    </div>
  );
}

// ─── Maîtrises ───────────────────────────────────────────────────────────────

/** Titre de chaque provenance de choix. */
const OWNER_TITLES = {
  race: t("Race"),
  subrace: t("Sous-race"),
  background: t("Historique"),
  level: t("Classe"),
} as const;

export function ProficienciesStep() {
  const { sheet } = useSheet();
  const onChoice = useChoiceDispatch();
  const choices = sheet.choices.filter(isProficiencyChoice);
  const owners = (["race", "subrace", "background", "level"] as const).filter((kind) =>
    choices.some((offered) => offered.owner.kind === kind),
  );
  const skills = Object.entries(sheet.skills)
    // La demi-maîtrise (Touche-à-tout) n'est pas une maîtrise de compétence.
    .filter(([, skill]) => skill.proficiency === "full" || skill.proficiency === "expertise")
    .map(([skill, value]) => ({
      name: SKILL_NAMES[skill as keyof typeof SKILL_NAMES] ?? skill,
      expertise: value.proficiency === "expertise",
    }))
    .sort((a, b) => a.name.localeCompare(b.name, "fr"));

  return (
    <div className="grid grid-cols-1 gap-4 text-sm lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
      <div>
        {owners.length === 0 && (
          <p className="text-neutral-500">
            {t("Aucun choix de maîtrise : la race, l'historique et la classe les donnent toutes.")}
          </p>
        )}
        {owners.map((kind) => (
          <div key={kind}>
            <SectionTitle>{OWNER_TITLES[kind]}</SectionTitle>
            <ChoiceList
              choices={choices.filter((offered) => offered.owner.kind === kind)}
              onChange={onChoice}
            />
          </div>
        ))}
      </div>
      <div>
        <SectionTitle>{t("Compétences maîtrisées")}</SectionTitle>
        <p>
          {skills.length === 0
            ? t("Aucune pour l'instant.")
            : skills
                .map((skill) => `${skill.name}${skill.expertise ? t(" (expertise)") : ""}`)
                .join(", ")}
        </p>
        <ProficiencySummary />
      </div>
    </div>
  );
}

// ─── Sorts ───────────────────────────────────────────────────────────────────

export function SpellsStep() {
  const { character, sheet, dispatch, find } = useSheet();
  const casters = sheet.spellcasting.classes;
  if (casters.length === 0) {
    return (
      <p className="text-sm text-neutral-500">
        {t(
          "Ce personnage ne lance pas de sorts. Un sort donné par un objet ou un don pourra s'ajouter depuis l'onglet Sorts de la fiche.",
        )}
      </p>
    );
  }
  return (
    <div className="flex flex-col gap-6 text-sm">
      {casters.map(({ classId }) => {
        const subclassIds = character.levels.flatMap((level) =>
          level.class.id === classId && level.subclass ? [level.subclass.id] : [],
        );
        const spellcasting = classSpellcasting(find, classId, subclassIds);
        if (!spellcasting) return null;
        const classLevel = sheet.classLevels[classId] ?? 0;
        // Dans l'assistant, tous les sorts de la classe sont à choisir : rien n'est encore connu.
        const toLearn = spellsToLearn(spellcasting, classLevel, { cantrips: 0, spells: 0 });
        const chosen = character.spells
          .filter((spell) => spell.source.kind === "class" && spell.source.classId === classId)
          .map((spell) => spell.spellRef.id);
        return (
          <div key={classId}>
            {casters.length > 1 && <SectionTitle>{entryName(find, classId)}</SectionTitle>}
            <SpellChoice
              classId={classId}
              toLearn={toLearn}
              preparesSpells={Boolean(spellcasting.preparesSpells)}
              chosen={chosen}
              onChange={(next) => {
                // Les sorts décochés sont retirés, en partant de la fin pour garder les positions.
                character.spells
                  .map((spell, index) => ({ spell, index }))
                  .filter(
                    ({ spell }) =>
                      spell.source.kind === "class" &&
                      spell.source.classId === classId &&
                      !next.includes(spell.spellRef.id),
                  )
                  .reverse()
                  .forEach(({ index }) => dispatch({ type: "removeSpell", index }));
                for (const id of next.filter((candidate) => !chosen.includes(candidate))) {
                  const entry = find(id);
                  if (entry?.type !== "spell") continue;
                  dispatch({
                    type: "addSpell",
                    spell: {
                      spellRef: refTo(entry),
                      source: { kind: "class", classId },
                      prepared: entry.data.level === 0 || !spellcasting.preparesSpells,
                    },
                  });
                }
              }}
            />
          </div>
        );
      })}
    </div>
  );
}

// ─── Personnage ──────────────────────────────────────────────────────────────

export function IdentityStep() {
  const { character, dispatch } = useSheet();
  return (
    <div className="flex flex-col gap-2 text-sm">
      <label className="flex flex-col gap-1">
        <span className="font-medium">{t("Nom")}</span>
        <CommitInput
          aria-label={t("Nom du personnage")}
          placeholder={t("Nom du personnage")}
          className="max-w-sm"
          value={character.identity.name}
          onCommit={(value) => dispatch({ type: "setIdentity", field: "name", value })}
        />
      </label>
      <NotesTab />
    </div>
  );
}
