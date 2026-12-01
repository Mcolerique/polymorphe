/**
 * Assistant de montée de niveau.
 *
 * Il travaille sur un brouillon : rien ne change sur la fiche avant la
 * validation. Les étapes : la classe et les points de vie, les choix du
 * nouveau niveau, les sorts appris (pour une classe de lanceur), l'équipement
 * de départ (au premier niveau du personnage), puis le récapitulatif de ce qui
 * change. La validation applique une seule action `levelUp`, qu'une
 * annulation défait d'un coup.
 */
import { useMemo, useState } from "react";
import type { Ref } from "@polymorphe/core";
import {
  compareSheets,
  compute,
  meetsPrerequisites,
  reduce,
  scoresOf,
  spellsToLearn,
  type Dnd5eAction,
  type Prerequisites,
} from "@polymorphe/dnd5e";
import { ABILITY_NAMES, humanize, localize, RESOURCE_NAMES, signed } from "../i18n.ts";
import { Button, Card, CommitNumber, cx, Select } from "../ui.tsx";
import { ChoiceList } from "./choices.tsx";
import { mergeChosenOptions } from "./featureSummary.ts";
import { useSheet } from "./context.ts";
import { entryName, sourceLabel } from "./labels.ts";
import { classSpellcasting, knownSpellCounts, SpellChoice } from "./SpellChoice.tsx";
import {
  resolveEquipment,
  startingSources,
  StartingEquipmentForm,
  type EquipmentSelection,
} from "./StartingEquipment.tsx";
import { t } from "../translate.ts";

/** Les étapes possibles ; « Sorts » et « Équipement » n'apparaissent que si elles servent. */
type StepId = "class" | "choices" | "spells" | "equipment" | "summary";
const STEP_NAMES: Record<StepId, string> = {
  class: t("Classe et points de vie"),
  choices: t("Choix"),
  spells: t("Sorts"),
  equipment: t("Équipement"),
  summary: t("Récapitulatif"),
};

/** Les prérequis sous forme lisible : « Force 13 ou Dextérité 13, Sagesse 13 ». */
function describePrerequisites(prerequisites: Prerequisites): string {
  return prerequisites
    .map((anyOf) =>
      anyOf.map(({ ability, minimum }) => `${ABILITY_NAMES[ability]} ${minimum}`).join(t(" ou ")),
    )
    .join(", ");
}

export function LevelUp({ onClose }: { onClose(): void }) {
  const { character, sheet, content, entries, find, dispatch } = useSheet();
  const levelIndex = character.levels.length;
  const takenClasses = Object.keys(sheet.classLevels);

  const [step, setStep] = useState(0);
  // Par défaut, on continue dans la dernière classe prise.
  const [classId, setClassId] = useState(character.levels.at(-1)?.class.id ?? "");
  const [hpMode, setHpMode] = useState<"average" | "rolled">("average");
  const [rolled, setRolled] = useState(1);
  const [subclassId, setSubclassId] = useState("");
  const [choices, setChoices] = useState<Record<string, string[]>>({});
  const [spellIds, setSpellIds] = useState<string[]>([]);
  const [equipment, setEquipment] = useState<EquipmentSelection>({});

  const classEntry = find(classId);
  const classData = classEntry?.type === "class" ? classEntry.data : undefined;
  const classLevel = (sheet.classLevels[classId] ?? 0) + 1;
  const die = classData?.hitDie ?? 0;
  // Au tout premier niveau du personnage, le dé de vie compte au maximum.
  const firstLevel = levelIndex === 0;
  const hpValue = firstLevel ? die : hpMode === "average" ? die / 2 + 1 : Math.min(rolled, die);
  // La sous-classe se choisit au niveau prévu, si elle ne l'a pas déjà été.
  const hasSubclass = character.levels.some(
    (level) => level.class.id === classId && level.subclass,
  );
  const needsSubclass = classData?.subclassLevel === classLevel && !hasSubclass;
  const subclassOptions = entries
    .filter((entry) => entry.type === "subclass" && entry.data.classId === classId)
    .map((entry) => ({ value: entry.id, label: localize(entry.name) }));

  // Magie de la classe, avec la sous-classe choisie maintenant ou plus tôt.
  const subclassIds = [
    ...(needsSubclass && subclassId ? [subclassId] : []),
    ...character.levels.flatMap((level) =>
      level.class.id === classId && level.subclass ? [level.subclass.id] : [],
    ),
  ];
  const spellcasting = classId ? classSpellcasting(find, classId, subclassIds) : undefined;
  const toLearn = spellcasting
    ? spellsToLearn(spellcasting, classLevel, knownSpellCounts(character, find, classId))
    : undefined;
  // L'équipement de départ vient de la première classe et de l'historique.
  const equipmentSources = firstLevel
    ? startingSources(classId, character.background?.ref.id, find)
    : [];

  const steps: StepId[] = [
    "class",
    "choices",
    ...(spellcasting ? (["spells"] as const) : []),
    ...(firstLevel ? (["equipment"] as const) : []),
    "summary",
  ];
  const stepId = steps[Math.min(step, steps.length - 1)] ?? "class";

  /** Référence vers la révision courante d'une entrée. */
  const refOf = (id: string): Ref | undefined => {
    const entry = find(id);
    return entry ? { id: entry.id, revision: entry.revision } : undefined;
  };

  // L'action qui sera appliquée, et la fiche telle qu'elle serait ensuite.
  const action = useMemo<Dnd5eAction | undefined>(() => {
    const classRef = refOf(classId);
    if (!classRef || !die) return undefined;
    const subclass = needsSubclass ? refOf(subclassId) : undefined;
    // Les sorts appris, rattachés à la classe. Un sort mineur est toujours
    // prêt ; un sort de grimoire attend d'être préparé.
    const spells = spellIds.flatMap((id) => {
      const entry = find(id);
      if (entry?.type !== "spell") return [];
      return [
        {
          spellRef: { id: entry.id, revision: entry.revision },
          source: { kind: "class" as const, classId },
          prepared: entry.data.level === 0 || !spellcasting?.preparesSpells,
        },
      ];
    });
    const picked = firstLevel
      ? resolveEquipment(equipmentSources, equipment, find).pick
      : undefined;
    return {
      type: "levelUp",
      class: classRef,
      hp: { mode: firstLevel || hpMode === "average" ? "average" : "rolled", value: hpValue },
      ...(subclass ? { subclass } : {}),
      choices,
      ...(spells.length > 0 ? { spells } : {}),
      ...(picked && (picked.items.length > 0 || picked.gold > 0) ? { equipment: picked } : {}),
    };
    // `refOf` et `find` lisent le contenu, qui ne change pas pendant la vie de
    // l'assistant ; la magie et les sources d'équipement découlent de la classe.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    classId,
    die,
    needsSubclass,
    subclassId,
    firstLevel,
    hpMode,
    hpValue,
    choices,
    spellIds,
    equipment,
  ]);

  const preview = useMemo(() => {
    if (!action) return undefined;
    const after = reduce(character, action, content);
    return { character: after, sheet: compute(after, content) };
  }, [action, character, content]);

  // Les choix du nouveau niveau, avec les réponses du brouillon.
  const newChoices = (preview?.sheet.choices ?? []).filter(
    (offered) => offered.owner.kind === "level" && offered.owner.index === levelIndex,
  );
  const pending = (preview?.sheet.pendingChoices ?? []).filter((pendingChoice) =>
    newChoices.some(
      (offered) =>
        offered.key === pendingChoice.choiceId && offered.source === pendingChoice.source,
    ),
  );
  const changes = preview ? compareSheets(sheet, preview.sheet) : undefined;

  // Multiclassage : il faut remplir les prérequis de la nouvelle classe et de
  // celles déjà prises. L'assistant prévient sans interdire.
  const scores = scoresOf(sheet);
  const multiclassing = levelIndex > 0 && !takenClasses.includes(classId);
  const unmet = multiclassing
    ? [classId, ...takenClasses].flatMap((id) => {
        const entry = find(id);
        if (entry?.type !== "class") return [];
        const prerequisites = entry.data.multiclassPrerequisites;
        return meetsPrerequisites(prerequisites, scores)
          ? []
          : [t("{0} demande {1}", [localize(entry.name), describePrerequisites(prerequisites)])];
      })
    : [];

  const classOptions = entries
    .filter((entry) => entry.type === "class")
    .map((entry) => ({
      value: entry.id,
      label: `${localize(entry.name)}${
        takenClasses.includes(entry.id)
          ? t(" (niveau {0})", [(sheet.classLevels[entry.id] ?? 0) + 1])
          : ""
      }`,
    }))
    .sort((a, b) => a.label.localeCompare(b.label, "fr"));

  const canContinue =
    stepId === "class" ? Boolean(action) && (!needsSubclass || Boolean(subclassId)) : true;
  const learned = action?.type === "levelUp" ? (action.spells ?? []) : [];
  const equipmentAdded = action?.type === "levelUp" ? action.equipment : undefined;
  const equipmentMissing = firstLevel
    ? resolveEquipment(equipmentSources, equipment, find).missing
    : 0;

  const validate = () => {
    if (!action) return;
    dispatch(action);
    onClose();
  };

  return (
    <Card className="border-neutral-400">
      <div className="mb-3 flex items-start justify-between gap-3">
        <div>
          <h2 className="font-semibold">
            {t("Monter au niveau")} {levelIndex + 1}
          </h2>
          <ol className="mt-1 flex gap-3 text-xs">
            {steps.map((id, index) => (
              <li
                key={id}
                className={cx(
                  id === stepId ? "font-semibold text-neutral-900" : "text-neutral-400",
                )}
              >
                {index + 1}. {STEP_NAMES[id]}
              </li>
            ))}
          </ol>
        </div>
        {/* « Annuler » est déjà le bouton de l'historique : on évite la confusion. */}
        <Button variant="ghost" onClick={onClose}>
          {t("Fermer sans valider")}
        </Button>
      </div>

      {stepId === "class" && (
        <div className="flex flex-col gap-4 text-sm">
          <div>
            <p className="mb-1 font-medium">{t("Classe")}</p>
            <Select
              aria-label={t("Classe du nouveau niveau")}
              placeholder={t("Choisir une classe")}
              value={classId}
              onChange={(value) => {
                setClassId(value);
                // Les choix dépendent de la classe : on repart de zéro.
                setChoices({});
                setSubclassId("");
                setRolled(1);
                setSpellIds([]);
                setEquipment({});
              }}
              options={classOptions}
            />
            {multiclassing && (
              <p className="mt-1 text-xs text-neutral-500">
                {t("Nouvelle classe : multiclassage. Les maîtrises accordées sont réduites.")}
              </p>
            )}
            {unmet.map((message) => (
              <p key={message} className="mt-1 text-xs text-amber-800">
                {t("Prérequis non remplis :")} {message}
                {t(". Vous pouvez continuer si votre MJ l'accepte.")}
              </p>
            ))}
          </div>

          {classData && (
            <div>
              <p className="mb-1 font-medium">{t("Points de vie gagnés")}</p>
              {firstLevel ? (
                <p className="text-neutral-600">
                  {t("Premier niveau : le dé de vie compte au maximum,")} {die} {t("PV")}{" "}
                  {signed(sheet.abilities.con.modifier)} {t("de Constitution.")}
                </p>
              ) : (
                <div className="flex flex-wrap items-center gap-4">
                  <label className="flex items-center gap-1">
                    <input
                      type="radio"
                      name="hp-mode"
                      checked={hpMode === "average"}
                      onChange={() => setHpMode("average")}
                    />
                    {t("Moyenne :")} {die / 2 + 1}
                  </label>
                  <label className="flex items-center gap-1">
                    <input
                      type="radio"
                      name="hp-mode"
                      checked={hpMode === "rolled"}
                      onChange={() => setHpMode("rolled")}
                    />
                    {t("Résultat du d")}
                    {die}
                    <CommitNumber
                      aria-label={t("Résultat du d{0}", [die])}
                      min={1}
                      max={die}
                      className="w-14"
                      value={rolled}
                      onCommit={(value) => {
                        setRolled(Math.min(Math.max(value, 1), die));
                        setHpMode("rolled");
                      }}
                    />
                  </label>
                  <span className="text-xs text-neutral-500">
                    {t("plus")} {signed(sheet.abilities.con.modifier)} {t("de Constitution")}
                  </span>
                </div>
              )}
            </div>
          )}

          {needsSubclass && (
            <div>
              <p className="mb-1 font-medium">{t("Sous-classe")}</p>
              <Select
                aria-label={t("Sous-classe")}
                placeholder={t("Choisir une sous-classe")}
                value={subclassId}
                onChange={(value) => {
                  setSubclassId(value);
                  setChoices({});
                }}
                options={subclassOptions}
              />
              <p className="mt-1 text-xs text-neutral-500">
                {localize(classEntry?.name)} {t("choisit sa voie au niveau")} {classLevel}.
              </p>
            </div>
          )}
        </div>
      )}

      {stepId === "choices" && (
        <div className="text-sm">
          {newChoices.length === 0 ? (
            <p className="text-neutral-500">{t("Ce niveau n'apporte aucun choix à faire.")}</p>
          ) : (
            <ChoiceList
              choices={newChoices}
              onChange={(offered, values) =>
                setChoices((previous) => ({ ...previous, [offered.key]: values }))
              }
            />
          )}
        </div>
      )}

      {stepId === "spells" && spellcasting && toLearn && (
        <div className="text-sm">
          <SpellChoice
            classId={classId}
            toLearn={toLearn}
            preparesSpells={Boolean(spellcasting.preparesSpells)}
            chosen={spellIds}
            onChange={setSpellIds}
          />
        </div>
      )}

      {stepId === "equipment" && (
        <div className="text-sm">
          <StartingEquipmentForm
            sources={equipmentSources}
            selection={equipment}
            onChange={setEquipment}
          />
          {!character.background && (
            <p className="mt-3 text-xs text-neutral-500">
              {t(
                "Pas encore d'historique : son équipement pourra s'ajouter plus tard depuis l'onglet Inventaire.",
              )}
            </p>
          )}
        </div>
      )}

      {stepId === "summary" && changes && (
        <div className="grid grid-cols-1 gap-4 text-sm md:grid-cols-2">
          <ul>
            {changes.hpMax && (
              <li>
                {t("Points de vie maximum :")} {changes.hpMax.before} → {changes.hpMax.after}
              </li>
            )}
            {changes.proficiencyBonus && (
              <li>
                {t("Bonus de maîtrise :")} {signed(changes.proficiencyBonus.before)} →{" "}
                {signed(changes.proficiencyBonus.after)}
              </li>
            )}
            {changes.abilities.map(({ ability, before, after }) => (
              <li key={ability}>
                {ABILITY_NAMES[ability]} : {before} → {after}
              </li>
            ))}
            {changes.slots.map(({ level, before, after }) => (
              <li key={level}>
                {t("Emplacements de niveau")} {level} : {before} → {after}
              </li>
            ))}
            {changes.pact && (
              <li>
                {t("Magie de pacte :")} {changes.pact.after?.count ?? 0}{" "}
                {t("emplacement(s) de niveau")} {changes.pact.after?.slotLevel ?? 0}
              </li>
            )}
            {changes.resources.map(({ id, name, before, after }) => (
              <li key={id}>
                {localize(name) || RESOURCE_NAMES[id] || humanize(id)} : {before} → {after}
              </li>
            ))}
          </ul>
          <div>
            <p className="font-medium">{t("Nouvelles capacités")}</p>
            {changes.newFeatures.length === 0 ? (
              <p className="text-neutral-500">{t("Aucune.")}</p>
            ) : (
              <ul>
                {mergeChosenOptions(changes.newFeatures).map((feature) => (
                  <li key={feature.id}>
                    {sourceLabel(find, feature.id) || localize(feature.name)}
                  </li>
                ))}
              </ul>
            )}
          </div>
          {learned.length > 0 && (
            <div>
              <p className="font-medium">{t("Sorts appris")}</p>
              <ul>
                {learned.map((spell) => (
                  <li key={spell.spellRef.id}>{entryName(find, spell.spellRef.id)}</li>
                ))}
              </ul>
            </div>
          )}
          {equipmentAdded && (
            <div>
              <p className="font-medium">{t("Équipement de départ")}</p>
              <ul>
                {equipmentAdded.items.map((item) => (
                  <li key={item.instanceId}>
                    {item.quantity > 1 ? `${item.quantity} × ` : ""}
                    {entryName(find, item.ref.id)}
                  </li>
                ))}
                {equipmentAdded.gold > 0 && (
                  <li>
                    {equipmentAdded.gold} {t("po")}
                  </li>
                )}
              </ul>
            </div>
          )}
          {equipmentMissing > 0 && (
            <p className="text-xs text-amber-800 md:col-span-2">
              {equipmentMissing > 1
                ? t("{0} choix d'équipement restent sans réponse : ils ne seront pas ajoutés.", [
                    equipmentMissing,
                  ])
                : t("1 choix d'équipement reste sans réponse : il ne sera pas ajouté.")}
            </p>
          )}
          {pending.length > 0 && (
            <p className="text-xs text-amber-800 md:col-span-2">
              {pending.length > 1
                ? t(
                    "{0} choix de ce niveau restent sans réponse. Vous pourrez y revenir dans l'onglet Construction.",
                    [pending.length],
                  )
                : t(
                    "1 choix de ce niveau reste sans réponse. Vous pourrez y revenir dans l'onglet Construction.",
                  )}
            </p>
          )}
        </div>
      )}

      <div className="mt-4 flex justify-between gap-2">
        <Button onClick={() => setStep(step - 1)} disabled={step === 0}>
          {t("Précédent")}
        </Button>
        {stepId !== "summary" ? (
          <Button variant="primary" onClick={() => setStep(step + 1)} disabled={!canContinue}>
            {t("Suivant")}
          </Button>
        ) : (
          <Button variant="primary" onClick={validate} disabled={!action}>
            {t("Valider le niveau")} {levelIndex + 1}
            {classEntry ? ` (${entryName(find, classEntry.id)} ${classLevel})` : ""}
          </Button>
        )}
      </div>
    </Card>
  );
}
