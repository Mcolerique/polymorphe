/**
 * Onglet Progression : rôles et rangs, points d'amélioration (PAM), et bilan
 * de la création « Formule complète ».
 */
import { useState } from "react";
import { MAX_LEVEL, ROLE_IDS, roleIpCost, type CreationProblem } from "@polymorphe/cpr";
import { Button, CommitNumber, Select, SectionTitle } from "../ui.tsx";
import { useCprSheet } from "./context.ts";
import { ROLE_ABILITY_NAMES, ROLE_NAMES, SKILL_NAMES, STAT_NAMES } from "./labels.ts";

/** Phrase lisible pour un écart aux règles de création. */
export function problemText(problem: CreationProblem): string {
  switch (problem.code) {
    case "stat-range":
      return `${STAT_NAMES[problem.stat].long} à ${problem.value} : entre 2 et 8 à la création.`;
    case "skill-max":
      return `${SKILL_NAMES[problem.skill]}${problem.specialty ? ` (${problem.specialty})` : ""} au niveau ${problem.level} : 6 au plus à la création.`;
    case "basic-skill-min":
      return `${SKILL_NAMES[problem.skill]} au niveau ${problem.level} : compétence de base, 2 au moins.`;
    case "no-role":
      return "Aucun rôle choisi.";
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
                  <span className="text-xs text-neutral-500"> · rôle principal</span>
                )}
                <span className="block text-xs text-neutral-500">
                  {ROLE_ABILITY_NAMES[ability] ?? ability}
                </span>
              </span>
              {mode === "creation" ? (
                <label className="flex items-center gap-1 text-xs text-neutral-500">
                  Rang
                  <CommitNumber
                    live
                    aria-label={`Rang de ${ROLE_NAMES[role]}`}
                    className="w-12 py-0"
                    min={1}
                    max={MAX_LEVEL}
                    value={rank}
                    onCommit={(value) => dispatch({ type: "setRole", role, rank: value })}
                  />
                </label>
              ) : (
                <>
                  <span className="tabular-nums">Rang {rank}</span>
                  <Button
                    disabled={next > MAX_LEVEL || sheet.ip.available < cost}
                    title={next > MAX_LEVEL ? "Rang maximum" : `${cost} PAM`}
                    onClick={() => dispatch({ type: "improveRole", role })}
                  >
                    Rang {next} ({cost} PAM)
                  </Button>
                </>
              )}
              {index > 0 && (
                <Button variant="ghost" onClick={() => dispatch({ type: "setMainRole", role })}>
                  Principal
                </Button>
              )}
              {mode === "creation" && (
                <Button
                  variant="ghost"
                  aria-label={`Retirer le rôle ${ROLE_NAMES[role]}`}
                  onClick={() => dispatch({ type: "removeRole", role })}
                >
                  Retirer
                </Button>
              )}
            </li>
          );
        })}
      </ul>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <Select
          aria-label="Rôle à ajouter"
          placeholder={character.roles.length === 0 ? "Choisir un rôle…" : "Autre rôle…"}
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
            Ajouter
          </Button>
        ) : (
          <Button
            disabled={!added || sheet.ip.available < roleIpCost(1)}
            title="Un nouveau rôle commence au rang 1. Le rôle actuel doit être au rang 4 au moins."
            onClick={() => {
              dispatch({ type: "improveRole", role: added as (typeof ROLE_IDS)[number] });
              setAdded("");
            }}
          >
            Prendre au rang 1 ({roleIpCost(1)} PAM)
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
        <span className="text-2xl font-semibold tabular-nums">{sheet.ip.available}</span> PAM
        disponibles{" "}
        <span className="text-neutral-500">
          ({sheet.ip.earned} gagnés, {sheet.ip.spent} dépensés)
        </span>
      </p>
      <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
        <CommitNumber
          aria-label="PAM gagnés pendant la session"
          min={0}
          value={gain}
          onCommit={(value) => setGain(Math.max(0, value))}
        />
        <Button onClick={() => dispatch({ type: "gainIp", amount: gain })}>Gagner</Button>
        <span className="ml-auto flex items-center gap-1 text-xs text-neutral-500">
          Correction : gagnés
          <CommitNumber
            aria-label="Total des PAM gagnés"
            className="w-16 py-0"
            min={0}
            value={character.ip.earned}
            onCommit={(earned) => dispatch({ type: "setIp", earned, spent: character.ip.spent })}
          />
          dépensés
          <CommitNumber
            aria-label="Total des PAM dépensés"
            className="w-16 py-0"
            min={0}
            value={character.ip.spent}
            onCommit={(spent) => dispatch({ type: "setIp", earned: character.ip.earned, spent })}
          />
        </span>
      </div>
      <p className="mt-1 text-xs text-neutral-500">
        Compétence : 20 PAM × niveau visé (40 pour une compétence (x2)). Rôle : 60 PAM × rang visé.
      </p>
    </>
  );
}

export function ProgressionTab() {
  const { sheet, mode } = useCprSheet();
  const { problems } = sheet.creation;
  return (
    <>
      <SectionTitle>Rôles</SectionTitle>
      <Roles />
      <SectionTitle>Points d'amélioration</SectionTitle>
      <ImprovementPoints />
      {mode === "creation" && (
        <>
          <SectionTitle>Création « Formule complète »</SectionTitle>
          {problems.length === 0 ? (
            <p className="text-sm text-green-700">Tout est conforme aux règles de création.</p>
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
