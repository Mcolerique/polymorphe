/**
 * Onglet Progression : rôles et rangs, points d'amélioration (PAM), et bilan
 * de la création « Formule complète ».
 */
import { useState } from "react";
import { MAX_LEVEL, ROLE_IDS, roleIpCost, type CreationProblem } from "@polymorphe/cpr";
import { Button, CommitNumber, Select, SectionTitle } from "../ui.tsx";
import { useCprSheet } from "./context.ts";
import { ROLE_ABILITY_NAMES, ROLE_NAMES, SKILL_NAMES, STAT_NAMES } from "./labels.ts";
import { t } from "../translate.ts";

/** Phrase lisible pour un écart aux règles de création. */
export function problemText(problem: CreationProblem): string {
  switch (problem.code) {
    case "stat-range":
      return t("{0} à {1} : entre 2 et 8 à la création.", [
        STAT_NAMES[problem.stat].long,
        problem.value,
      ]);
    case "skill-max":
      return t("{0}{1} au niveau {2} : 6 au plus à la création.", [
        SKILL_NAMES[problem.skill],
        problem.specialty ? ` (${problem.specialty})` : "",
        problem.level,
      ]);
    case "basic-skill-min":
      return t("{0} au niveau {1} : compétence de base, 2 au moins.", [
        SKILL_NAMES[problem.skill],
        problem.level,
      ]);
    case "no-role":
      return t("Aucun rôle choisi.");
  }
}

function Roles() {
  const { character, sheet, dispatch, mode } = useCprSheet();
  const [added, setAdded] = useState("");
  const free = ROLE_IDS.filter((role) => !character.roles.some((taken) => taken.role === role));

  return (
    <>
      <ul className="text-sm">
        {sheet.roles.map(({ role, ability, rank }, index) => {
          const next = rank + 1;
          const cost = roleIpCost(next);
          return (
            <li
              key={role}
              className="flex flex-wrap items-center gap-2 border-t border-neutral-100 py-1 first:border-t-0"
            >
              <span className="min-w-0 flex-1">
                <span className="font-medium">{ROLE_NAMES[role]}</span>
                {index === 0 && sheet.roles.length > 1 && (
                  <span className="text-xs text-neutral-500"> {t("· rôle principal")}</span>
                )}
                <span className="block text-xs text-neutral-500">
                  {ROLE_ABILITY_NAMES[ability] ?? ability}
                </span>
              </span>
              {mode === "creation" ? (
                <label className="flex items-center gap-1 text-xs text-neutral-500">
                  {t("Rang")}
                  <CommitNumber
                    live
                    aria-label={t("Rang de {0}", [ROLE_NAMES[role]])}
                    className="w-12 py-0"
                    min={1}
                    max={MAX_LEVEL}
                    value={rank}
                    onCommit={(value) => dispatch({ type: "setRole", role, rank: value })}
                  />
                </label>
              ) : (
                <>
                  <span className="tabular-nums">
                    {t("Rang")} {rank}
                  </span>
                  <Button
                    disabled={next > MAX_LEVEL || sheet.ip.available < cost}
                    title={next > MAX_LEVEL ? t("Rang maximum") : t("{0} PAM", [cost])}
                    onClick={() => dispatch({ type: "improveRole", role })}
                  >
                    {t("Rang")} {next} ({cost} {t("PAM)")}
                  </Button>
                </>
              )}
              {index > 0 && (
                <Button variant="ghost" onClick={() => dispatch({ type: "setMainRole", role })}>
                  {t("Principal")}
                </Button>
              )}
              {mode === "creation" && (
                <Button
                  variant="ghost"
                  aria-label={t("Retirer le rôle {0}", [ROLE_NAMES[role]])}
                  onClick={() => dispatch({ type: "removeRole", role })}
                >
                  {t("Retirer")}
                </Button>
              )}
            </li>
          );
        })}
      </ul>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <Select
          aria-label={t("Rôle à ajouter")}
          placeholder={character.roles.length === 0 ? t("Choisir un rôle…") : t("Autre rôle…")}
          value={added}
          onChange={setAdded}
          options={free.map((role) => ({ value: role, label: ROLE_NAMES[role] }))}
        />
        {mode === "creation" ? (
          <Button
            disabled={!added}
            onClick={() => {
              const role = added as (typeof ROLE_IDS)[number];
              // Le rôle de départ commence au rang 4 ; un rôle de plus, au rang 1.
              dispatch({ type: "setRole", role, rank: character.roles.length === 0 ? 4 : 1 });
              setAdded("");
            }}
          >
            {t("Ajouter")}
          </Button>
        ) : (
          <Button
            disabled={!added || sheet.ip.available < roleIpCost(1)}
            title={t(
              "Un nouveau rôle commence au rang 1. Le rôle actuel doit être au rang 4 au moins.",
            )}
            onClick={() => {
              dispatch({ type: "improveRole", role: added as (typeof ROLE_IDS)[number] });
              setAdded("");
            }}
          >
            {t("Prendre au rang 1 (")}
            {roleIpCost(1)} {t("PAM)")}
          </Button>
        )}
      </div>
    </>
  );
}

function ImprovementPoints() {
  const { character, sheet, dispatch } = useCprSheet();
  const [gain, setGain] = useState(10);
  return (
    <>
      <p className="text-sm">
        <span className="text-2xl font-semibold tabular-nums">{sheet.ip.available}</span>{" "}
        {t("PAM disponibles")}{" "}
        <span className="text-neutral-500">
          ({sheet.ip.earned} {t("gagnés,")} {sheet.ip.spent} {t("dépensés)")}
        </span>
      </p>
      <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
        <CommitNumber
          aria-label={t("PAM gagnés pendant la session")}
          min={0}
          value={gain}
          onCommit={(value) => setGain(Math.max(0, value))}
        />
        <Button onClick={() => dispatch({ type: "gainIp", amount: gain })}>{t("Gagner")}</Button>
        <span className="ml-auto flex items-center gap-1 text-xs text-neutral-500">
          {t("Correction : gagnés")}
          <CommitNumber
            aria-label={t("Total des PAM gagnés")}
            className="w-16 py-0"
            min={0}
            value={character.ip.earned}
            onCommit={(earned) => dispatch({ type: "setIp", earned, spent: character.ip.spent })}
          />
          {t("dépensés")}
          <CommitNumber
            aria-label={t("Total des PAM dépensés")}
            className="w-16 py-0"
            min={0}
            value={character.ip.spent}
            onCommit={(spent) => dispatch({ type: "setIp", earned: character.ip.earned, spent })}
          />
        </span>
      </div>
      <p className="mt-1 text-xs text-neutral-500">
        {t(
          "Compétence : 20 PAM × niveau visé (40 pour une compétence (x2)). Rôle : 60 PAM × rang visé.",
        )}
      </p>
    </>
  );
}

export function ProgressionTab() {
  const { sheet, mode } = useCprSheet();
  const { problems } = sheet.creation;
  return (
    <>
      <SectionTitle>{t("Rôles")}</SectionTitle>
      <Roles />
      <SectionTitle>{t("Points d'amélioration")}</SectionTitle>
      <ImprovementPoints />
      {mode === "creation" && (
        <>
          <SectionTitle>{t("Création « Formule complète »")}</SectionTitle>
          {problems.length === 0 ? (
            <p className="text-sm text-green-700">
              {t("Tout est conforme aux règles de création.")}
            </p>
          ) : (
            <ul className="list-disc pl-5 text-sm text-amber-800">
              {problems.map((problem, index) => (
                <li key={index}>{problemText(problem)}</li>
              ))}
            </ul>
          )}
        </>
      )}
    </>
  );
}
