/**
 * Les compétences, rangées par catégorie comme sur la feuille du livre.
 *
 * - En création : le niveau se saisit librement et le total des points
 *   s'affiche face aux 86 de la « Formule complète ».
 * - En partie : le niveau monte d'un cran à la fois, payé en PAM.
 *
 * Les compétences à précision (langue, guide local…) ont une ligne par
 * précision, qu'on ajoute, nomme et retire ici.
 */
import { useState } from "react";
import {
  CREATION,
  MAX_LEVEL,
  SKILL_CATEGORIES,
  skillIpCost,
  skillRule,
  SKILLS,
  type SIMPLE_SKILLS,
  type Skill,
  type SkillLine,
  type Specialty,
} from "@polymorphe/cpr";
import { Button, Card, CommitInput, CommitNumber, cx, SectionTitle } from "../ui.tsx";
import { useCprSheet } from "./context.ts";
import { SKILL_CATEGORY_NAMES, SKILL_NAMES, SPECIALTY_HINTS, STAT_NAMES } from "./labels.ts";
import { Value } from "./Value.tsx";
import { t } from "../translate.ts";

type SimpleSkill = (typeof SIMPLE_SKILLS)[number];

/** Niveau d'une ligne : saisie libre en création, achat en PAM en partie. */
function Level({ line, specialty }: { line: SkillLine; specialty?: Specialty }) {
  const { character, sheet, dispatch, mode } = useCprSheet();
  const stored = specialty ? specialty.level : (character.skills[line.skill as SimpleSkill] ?? 0);
  const name = SKILL_NAMES[line.skill];

  if (mode === "creation") {
    const tooHigh = stored > CREATION.skillMax;
    const tooLow =
      skillRule(line.skill).basic && !specialty?.origin && stored < CREATION.basicSkillMin;
    return (
      <CommitNumber
        live
        aria-label={t("Niveau de {0}{1}", [name, specialty ? ` (${specialty.name})` : ""])}
        className={cx("w-12 py-0", (tooHigh || tooLow) && "border-amber-500")}
        min={0}
        max={MAX_LEVEL}
        value={stored}
        onCommit={(level) =>
          dispatch(
            specialty
              ? { type: "updateSpecialty", id: specialty.id, changes: { level } }
              : { type: "setSkill", skill: line.skill as SimpleSkill, level },
          )
        }
      />
    );
  }

  const next = stored + 1;
  const cost = skillIpCost(line.skill, next);
  const affordable = next <= MAX_LEVEL && sheet.ip.available >= cost;
  return (
    <span className="flex items-center gap-1">
      <span className="w-5 text-right tabular-nums">{stored}</span>
      <Button
        variant="ghost"
        className="px-1 py-0 text-xs"
        disabled={!affordable}
        title={
          next > MAX_LEVEL
            ? t("Niveau maximum")
            : t("Passer au niveau {0} : {1} PAM ({2} disponibles)", [
                next,
                cost,
                sheet.ip.available,
              ])
        }
        aria-label={t("Améliorer {0} au niveau {1} pour {2} PAM", [name, next, cost])}
        onClick={() =>
          dispatch(
            specialty
              ? { type: "improveSpecialty", id: specialty.id }
              : { type: "improveSkill", skill: line.skill as SimpleSkill },
          )
        }
      >
        +
      </Button>
    </span>
  );
}

/** Une ligne de compétence. */
function Row({ line }: { line: SkillLine }) {
  const { character, dispatch } = useCprSheet();
  const rule = skillRule(line.skill);
  const specialty = line.specialty
    ? character.specialties.find((candidate) => candidate.id === line.specialty?.id)
    : undefined;
  const label = SKILL_NAMES[line.skill];
  return (
    <li className="py-0.5 text-sm">
      <div className="flex items-center gap-2">
        <span className={cx("min-w-0 flex-1", rule.basic && "font-medium")}>
          {label}
          {rule.difficult && <span className="text-xs text-neutral-500"> (x2)</span>}
          {specialty?.origin && (
            <span className="text-xs font-normal text-neutral-500"> {t("· langue d'origine")}</span>
          )}
        </span>
        <span className="w-10 text-xs text-neutral-500">{STAT_NAMES[line.stat].short}</span>
        <Level line={line} {...(specialty && { specialty })} />
        <Value
          computed={line.total}
          target={specialty ? `skill:${line.skill}:${specialty.id}` : `skill:${line.skill}`}
          label={specialty ? `${label} (${specialty.name})` : label}
          className="w-8 text-right font-semibold"
        />
        {/* Emplacement fixe du bouton de retrait : les colonnes restent alignées. */}
        <span className="w-5 shrink-0">
          {specialty && (
            <Button
              variant="ghost"
              className="px-1 py-0 text-xs text-neutral-400"
              aria-label={t("Retirer {0} ({1})", [label, specialty.name || t("sans précision")])}
              onClick={() => dispatch({ type: "removeSpecialty", id: specialty.id })}
            >
              ×
            </Button>
          )}
        </span>
      </div>
      {/* La précision a sa propre ligne : elle reste lisible même dans une colonne étroite. */}
      {specialty && (
        <CommitInput
          aria-label={t("Précision de {0}", [label])}
          placeholder={t("Précisez : {0}", [SPECIALTY_HINTS[line.skill] ?? t("précision")])}
          className="mt-0.5 ml-3 w-[calc(100%-2rem)] py-0.5 text-sm"
          value={specialty.name}
          onCommit={(name) =>
            dispatch({ type: "updateSpecialty", id: specialty.id, changes: { name } })
          }
        />
      )}
    </li>
  );
}

/** Ajoute une ligne à une compétence à précision. */
function AddSpecialty({ skill }: { skill: Skill }) {
  const { dispatch } = useCprSheet();
  return (
    <li>
      <Button
        variant="ghost"
        className="py-0 text-xs text-neutral-500"
        onClick={() =>
          dispatch({
            type: "addSpecialty",
            specialty: {
              id: crypto.randomUUID(),
              skill: skill as Specialty["skill"],
              name: "",
              level: 0,
            },
          })
        }
      >
        + {SKILL_NAMES[skill]}
      </Button>
    </li>
  );
}

export function Skills() {
  const { sheet, mode, budgets } = useCprSheet();
  const budget = budgets?.skills ?? CREATION.skillPoints;
  const [query, setQuery] = useState("");
  const [hideZero, setHideZero] = useState(false);
  const needle = query.trim().toLocaleLowerCase("fr");
  const points = sheet.creation.skillPoints;

  const visible = (line: SkillLine) =>
    (!needle ||
      SKILL_NAMES[line.skill].toLocaleLowerCase("fr").includes(needle) ||
      line.specialty?.name.toLocaleLowerCase("fr").includes(needle)) &&
    (!hideZero || line.level.total > 0);

  return (
    // Les colonnes dépendent de la largeur de la carte, pas de l'écran : dans
    // une colonne étroite (assistant de création), les lignes restent lisibles.
    <Card className="@container">
      <SectionTitle
        aside={
          mode === "creation" ? (
            <span className={cx(points !== budget && "text-amber-700")}>
              {points} / {budget} {t("points")}
            </span>
          ) : (
            <span>
              {sheet.ip.available} {t("PAM disponibles")}
            </span>
          )
        }
      >
        {t("Compétences")}
      </SectionTitle>
      <div className="mb-2 flex items-center gap-2">
        <input
          type="search"
          aria-label={t("Filtrer les compétences")}
          placeholder={t("Filtrer")}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          className="min-w-0 flex-1 rounded-md border border-neutral-300 px-2 py-1 text-sm"
        />
        <label className="flex items-center gap-1 text-xs text-neutral-600">
          <input
            type="checkbox"
            checked={hideZero}
            onChange={(event) => setHideZero(event.target.checked)}
          />
          {t("Masquer le niveau 0")}
        </label>
      </div>
      <div className="columns-1 gap-4 @2xl:columns-2">
        {SKILL_CATEGORIES.map((category) => {
          const skills = SKILLS.filter((skill) => skillRule(skill).category === category);
          const lines = sheet.skills.filter(
            (line) => skillRule(line.skill).category === category && visible(line),
          );
          // En création, on peut ajouter une précision même si la catégorie est filtrée.
          const specialized = skills.filter((skill) => skillRule(skill).specialized);
          if (lines.length === 0 && (needle || hideZero)) return null;
          return (
            <section key={category} className="mb-3 break-inside-avoid">
              <h4 className="text-xs font-semibold tracking-wide text-neutral-500 uppercase">
                {SKILL_CATEGORY_NAMES[category]}
              </h4>
              <ul>
                {lines.map((line) => (
                  <Row key={line.specialty?.id ?? line.skill} line={line} />
                ))}
                {!needle &&
                  !hideZero &&
                  specialized.map((skill) => <AddSpecialty key={skill} skill={skill} />)}
              </ul>
            </section>
          );
        })}
      </div>
    </Card>
  );
}
