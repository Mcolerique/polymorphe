/**
 * Assistant de création D&D 5e : race, classe, historique, niveau et
 * caractéristiques, capacités de classe, maîtrises, sorts, équipement, puis
 * le personnage lui-même.
 *
 * Le brouillon est un vrai personnage, recalculé à chaque modification : les
 * composants de la fiche (choix, sorts, inventaire) s'y branchent par le même
 * contexte. Les niveaux se reconstruisent quand la classe ou le niveau de
 * départ change.
 */
import { useMemo, useState } from "react";
import { createContentPack } from "@polymorphe/core";
import {
  ABILITIES,
  dnd5e,
  type Ability,
  type Dnd5eCharacter,
  type Dnd5eContentEntry,
} from "@polymorphe/dnd5e";
import { loadContentFor } from "../../content.ts";
import { SheetContext, type SheetContextValue } from "../../sheet/context.ts";
import { entryName } from "../../sheet/labels.ts";
import { classSpellcasting } from "../../sheet/SpellChoice.tsx";
import { InventoryTab } from "../../sheet/tabs/InventoryTab.tsx";
import { CreationWizard, type WizardStep } from "../CreationWizard.tsx";
import { useDraftEditor } from "../useDraftEditor.ts";
import {
  AbilitiesStep,
  BackgroundStep,
  ClassFeaturesStep,
  ClassStep,
  IdentityStep,
  ProficienciesStep,
  RaceStep,
  ReplaceContext,
  SpellsStep,
  type AbilityMethod,
} from "./steps.tsx";
import {
  isProficiencyChoice,
  missingSpells,
  POINT_BUDGET,
  pointsSpent,
  unansweredCount,
  withLevels,
} from "./rules.ts";
import { t } from "../../translate.ts";

type Loaded = { entries: Dnd5eContentEntry[] };

/** Charge le contenu proposé à la création. */
export async function loadDnd5eCreation(): Promise<Loaded> {
  const { current } = await loadContentFor("dnd5e", []);
  return { entries: current };
}

/** Un personnage neuf, prêt pour l'achat de points : toutes les caractéristiques à 8. */
function blankCharacter(): Dnd5eCharacter {
  const character = dnd5e.create();
  return {
    ...character,
    abilities: Object.fromEntries(ABILITIES.map((ability) => [ability, 8])) as Record<
      Ability,
      number
    >,
  };
}

function Creator({ entries, onCreate }: Loaded & { onCreate(data: unknown): Promise<void> }) {
  const content = useMemo(() => createContentPack(entries), [entries]);
  const byId = useMemo(() => new Map(entries.map((entry) => [entry.id, entry])), [entries]);
  const editor = useDraftEditor(dnd5e, content, blankCharacter);
  const { character, sheet, replace } = editor;
  // La classe et le niveau se lisent sur les niveaux du brouillon : une
  // annulation les remet d'accord. Sans classe, le niveau voulu est gardé à part.
  const [wantedLevel, setWantedLevel] = useState(1);
  const classId = character.levels[0]?.class.id ?? "";
  const level = character.levels.length || wantedLevel;
  const [method, setMethod] = useState<AbilityMethod>("pointBuy");

  const value = useMemo<SheetContextValue>(
    () => ({
      ...editor,
      content,
      entries,
      // Les objets maison du personnage passent avant le contenu partagé.
      find: (id) => editor.character.homebrew.find((entry) => entry.id === id) ?? byId.get(id),
      // La montée de niveau n'a pas cours ici : le niveau se choisit à l'étape dédiée.
      openLevelUp: () => {},
    }),
    [editor, content, entries, byId],
  );

  /** Reconstruit les niveaux pour une classe et un niveau de départ. */
  const rebuild = (nextClass: string, nextLevel: number) => {
    setWantedLevel(nextLevel);
    replace(withLevels(character, byId.get(nextClass), nextLevel, content));
  };

  // Ce qui manque, étape par étape.
  const raceId = character.race?.ref.id;
  const hasSubraces = entries.some(
    (entry) => entry.type === "subrace" && entry.data.raceId === raceId,
  );
  const pendingOf = (filter: (offered: (typeof sheet.choices)[number]) => boolean) =>
    unansweredCount(sheet.choices.filter(filter));
  const racePending = pendingOf(
    (offered) =>
      (offered.owner.kind === "race" || offered.owner.kind === "subrace") &&
      !isProficiencyChoice(offered),
  );
  const classPending = pendingOf(
    (offered) => offered.owner.kind === "level" && !isProficiencyChoice(offered),
  );
  const proficiencyPending = pendingOf(isProficiencyChoice);
  const classEntry = byId.get(classId);
  const subclassLevel = classEntry?.type === "class" ? classEntry.data.subclassLevel : undefined;
  const needsSubclass =
    subclassLevel !== undefined &&
    level >= subclassLevel &&
    !character.levels.some((entry) => entry.subclass);
  const spent = pointsSpent(character.abilities);
  const find = value.find;
  const spellNotes = missingSpells(character, sheet, find, (id) =>
    classSpellcasting(
      find,
      id,
      character.levels.flatMap((entry) =>
        entry.class.id === id && entry.subclass ? [entry.subclass.id] : [],
      ),
    ),
  ).map(({ classId: casterId, cantrips, spells }) => {
    const parts = [
      ...(cantrips > 0
        ? [cantrips > 1 ? t("{0} sorts mineurs", [cantrips]) : t("1 sort mineur")]
        : []),
      ...(spells > 0 ? [spells > 1 ? t("{0} sorts", [spells]) : t("1 sort")] : []),
    ];
    return t("{0} : encore {1} à choisir.", [entryName(find, casterId), parts.join(t(" et "))]);
  });

  const steps: WizardStep[] = [
    {
      id: "race",
      title: t("Race"),
      intro: t("Le peuple du personnage : sa vitesse, sa taille et ses traits."),
      content: <RaceStep />,
      notes: [
        ...(!raceId ? [t("Choisissez une race.")] : []),
        ...(hasSubraces && !character.subrace ? [t("Choisissez une sous-race.")] : []),
        ...(racePending > 0 ? [t("{0} choix de race à faire.", [racePending])] : []),
      ],
    },
    {
      id: "class",
      title: t("Classe"),
      intro: t(
        "Le métier d'aventurier du personnage : ses points de vie, ses aptitudes, sa magie.",
      ),
      content: <ClassStep classId={classId} onSelect={(id) => rebuild(id, level)} />,
      notes: classId ? [] : [t("Choisissez une classe.")],
    },
    {
      id: "background",
      title: t("Historique"),
      intro: t("Ce que faisait le personnage avant l'aventure."),
      content: <BackgroundStep />,
      notes: character.background ? [] : [t("Choisissez un historique.")],
    },
    {
      id: "abilities",
      title: t("Niveau et caractéristiques"),
      intro: t("Le niveau de départ du personnage, puis les valeurs de ses six caractéristiques."),
      content: (
        <AbilitiesStep
          classId={classId}
          level={level}
          onLevel={(next) => rebuild(classId, next)}
          method={method}
          onMethod={setMethod}
        />
      ),
      notes:
        method === "pointBuy" && spent !== POINT_BUDGET
          ? [
              spent === undefined
                ? t("À l'achat de points, chaque score va de 8 à 15.")
                : spent < POINT_BUDGET
                  ? POINT_BUDGET - spent > 1
                    ? t("Il reste {0} points à dépenser.", [POINT_BUDGET - spent])
                    : t("Il reste 1 point à dépenser.")
                  : spent - POINT_BUDGET > 1
                    ? t("{0} points de trop.", [spent - POINT_BUDGET])
                    : t("1 point de trop."),
            ]
          : [],
    },
    {
      id: "features",
      title: t("Capacités de classe"),
      intro: t(
        "Selon la classe et le niveau, quelques choix de personnalisation. Si votre MD l'autorise, un don peut remplacer une augmentation de caractéristiques.",
      ),
      content: <ClassFeaturesStep classId={classId} />,
      notes: [
        ...(needsSubclass ? [t("Choisissez une sous-classe.")] : []),
        ...(classPending > 0 ? [t("{0} choix de classe à faire.", [classPending])] : []),
      ],
    },
    {
      id: "proficiencies",
      title: t("Maîtrises"),
      intro: t("Les compétences, outils et langues que maîtrise le personnage."),
      content: <ProficienciesStep />,
      notes:
        proficiencyPending > 0 ? [t("{0} choix de maîtrise à faire.", [proficiencyPending])] : [],
    },
    {
      id: "spells",
      title: t("Sorts connus"),
      intro: t(
        "Les sorts mineurs et les sorts que connaît le personnage, dans la liste de sa classe.",
      ),
      content: <SpellsStep />,
      notes: spellNotes,
    },
    {
      id: "equipment",
      title: t("Équipement"),
      intro: t(
        "L'équipement de départ de la classe et de l'historique ; n'importe quel autre objet peut s'y ajouter.",
      ),
      content: <InventoryTab startingOpen />,
    },
    {
      id: "identity",
      title: t("Personnage"),
      intro: t("Les derniers détails : nom, personnalité, apparence, histoire."),
      content: <IdentityStep />,
      notes: character.identity.name.trim() ? [] : [t("Donnez un nom au personnage.")],
    },
  ];

  return (
    <SheetContext.Provider value={value}>
      <ReplaceContext.Provider value={replace}>
        <CreationWizard
          systemName="D&D 5e"
          steps={steps}
          undo={editor.undo}
          redo={editor.redo}
          canUndo={editor.canUndo}
          canRedo={editor.canRedo}
          // Le personnage commence en pleine forme, quelles que soient les
          // modifications faites après le choix du niveau (Constitution…).
          onFinish={() =>
            onCreate({
              ...character,
              state: {
                ...character.state,
                hp: { ...character.state.hp, current: sheet.hpMax.total },
              },
            })
          }
        />
      </ReplaceContext.Provider>
    </SheetContext.Provider>
  );
}

/** L'assistant de création D&D 5e. `loaded` vient de `loadDnd5eCreation`. */
export function Dnd5eCreator({
  loaded,
  onCreate,
}: {
  loaded: unknown;
  onCreate(data: unknown): Promise<void>;
}) {
  const { entries } = loaded as Loaded;
  return <Creator entries={entries} onCreate={onCreate} />;
}
