/**
 * Onglet Progression : cases de progression de fin de séance, évolutions et
 * moment d'équilibre, puis bilan de la création.
 */
import { useState } from "react";
import {
  ADVANCEMENT_LIMITS,
  ADVANCEMENTS,
  GROWTH_PER_ADVANCEMENT,
  STATS,
  type Advancement,
  type CreationProblem,
  type Stat,
} from "@polymorphe/avatar";
import { localize } from "../i18n.ts";
import { Button, cx, SectionTitle, Select } from "../ui.tsx";
import { useAvatarSheet } from "./context.ts";
import { ADVANCEMENT_NAMES, GROWTH_QUESTIONS, STAT_NAMES } from "./labels.ts";
import { t } from "../translate.ts";

/** Phrase lisible pour un écart aux règles de création. */
export function problemText(problem: CreationProblem): string {
  switch (problem.code) {
    case "no-playbook":
      return t("Aucun livret choisi.");
    case "no-stat-boost":
      return t("Le +1 de création n'est pas attribué.");
    case "moves":
      return t("{0} manœuvre(s) de livret choisie(s) sur {1}.", [problem.chosen, problem.expected]);
  }
}

/** Choix d'une évolution : son type, et la caractéristique s'il le faut. */
function AdvancementPicker({
  label,
  onPick,
}: {
  label: string;
  onPick(kind: Advancement, stat?: Stat): void;
}) {
  const { character } = useAvatarSheet();
  const [kind, setKind] = useState<Advancement | "">("");
  const [stat, setStat] = useState<Stat | "">("");
  // Les évolutions dont il ne reste plus de case ne sont plus proposées.
  const options = ADVANCEMENTS.filter((candidate) => {
    const limit = ADVANCEMENT_LIMITS[candidate];
    const taken = character.advancements.filter((a) => a.kind === candidate).length;
    return limit === undefined || taken < limit;
  });
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Select
        aria-label={t("Évolution")}
        placeholder={t("Choisir une évolution…")}
        value={kind}
        onChange={(value) => setKind(value as Advancement | "")}
        options={options.map((value) => ({ value, label: ADVANCEMENT_NAMES[value] }))}
      />
      {kind === "stat" && (
        <Select
          aria-label={t("Caractéristique augmentée")}
          placeholder={t("Laquelle ?")}
          value={stat}
          onChange={(value) => setStat(value as Stat | "")}
          options={STATS.map((value) => ({ value, label: STAT_NAMES[value] }))}
        />
      )}
      <Button
        variant="primary"
        disabled={!kind || (kind === "stat" && !stat)}
        onClick={() => {
          if (!kind) return;
          onPick(kind, stat || undefined);
          setKind("");
          setStat("");
        }}
      >
        {label}
      </Button>
    </div>
  );
}

export function ProgressionTab() {
  const { character, sheet, find, dispatch } = useAvatarSheet();
  const playbook = character.playbook ? find(character.playbook.id) : undefined;
  const ownQuestion = playbook?.type === "playbook" ? playbook.data.growthQuestion : undefined;
  const moment = playbook?.type === "playbook" ? playbook.data.momentOfBalance : undefined;
  const { marked } = sheet.growth;

  return (
    <>
      <SectionTitle aside={`${marked} / ${GROWTH_PER_ADVANCEMENT}`}>
        {t("Progression")}
      </SectionTitle>
      <div className="flex gap-1">
        {Array.from({ length: GROWTH_PER_ADVANCEMENT }, (_, index) => {
          const checked = index < marked;
          return (
            <button
              key={index}
              type="button"
              aria-label={t("Progression {0} sur {1} : {2}", [
                index + 1,
                GROWTH_PER_ADVANCEMENT,
                checked ? t("cochée") : t("libre"),
              ])}
              onClick={() => dispatch({ type: "setGrowth", value: checked ? index : index + 1 })}
              className={cx(
                "h-7 flex-1 rounded border-2",
                checked ? "border-neutral-900 bg-neutral-900" : "border-neutral-300 bg-white",
              )}
            />
          );
        })}
      </div>
      <details className="mt-2 text-sm">
        <summary className="cursor-pointer text-neutral-600">
          {t("Questions de fin de séance (une case par « oui »)")}
        </summary>
        <ul className="mt-1 list-disc pl-5 text-neutral-700">
          {GROWTH_QUESTIONS.map((question) => (
            <li key={question}>{question}</li>
          ))}
          {ownQuestion && <li className="font-medium">{localize(ownQuestion)}</li>}
        </ul>
      </details>
      {sheet.growth.advancementReady && (
        <div className="mt-3 rounded-lg bg-green-50 p-3 text-sm">
          <p className="mb-2 text-green-900">
            {t("Quatre cases cochées : choisissez une évolution.")}
          </p>
          <AdvancementPicker
            label={t("Prendre")}
            onPick={(kind, stat) =>
              dispatch({ type: "takeAdvancement", kind, ...(stat && { stat }) })
            }
          />
          <p className="mt-1 text-xs text-green-900">
            {t(
              "Pour une manœuvre, choisissez-la ensuite dans l'onglet Manœuvres ; pour le centre, décalez-le sous la jauge d'équilibre.",
            )}
          </p>
        </div>
      )}

      <SectionTitle>{t("Évolutions prises")}</SectionTitle>
      {character.advancements.length === 0 ? (
        <p className="text-sm text-neutral-500">{t("Aucune pour l'instant.")}</p>
      ) : (
        <ul className="text-sm">
          {character.advancements.map((advancement, index) => (
            <li key={index} className="flex items-center justify-between gap-2 py-0.5">
              <span>
                {ADVANCEMENT_NAMES[advancement.kind]}
                {advancement.stat && t(" : {0}", [STAT_NAMES[advancement.stat]])}
              </span>
              <Button
                variant="ghost"
                className="py-0 text-xs"
                onClick={() => dispatch({ type: "removeAdvancement", index })}
              >
                {t("Retirer")}
              </Button>
            </li>
          ))}
        </ul>
      )}
      <details className="mt-2 text-sm">
        <summary className="cursor-pointer text-neutral-600">
          {t("Ajouter une évolution déjà prise (personnage existant)")}
        </summary>
        <div className="mt-2">
          <AdvancementPicker
            label={t("Ajouter")}
            onPick={(kind, stat) =>
              dispatch({ type: "addAdvancement", kind, ...(stat && { stat }) })
            }
          />
        </div>
      </details>

      <SectionTitle>{t("Moment d'équilibre")}</SectionTitle>
      {moment && <p className="text-sm whitespace-pre-line text-neutral-700">{localize(moment)}</p>}
      <p className="mt-1 flex flex-wrap items-center gap-2 text-sm">
        {sheet.moment.available ? (
          <>
            <span className="text-green-800">{t("Débloqué.")}</span>
            <Button
              disabled={!sheet.moment.usable}
              title={
                sheet.moment.usable
                  ? undefined
                  : t("Utilisable seulement quand l'équilibre est au centre")
              }
              onClick={() => dispatch({ type: "useMoment" })}
            >
              {t("Utiliser le moment d'équilibre")}
            </Button>
            {!sheet.moment.usable && (
              <span className="text-xs text-neutral-500">
                {t("L'équilibre doit être au centre.")}
              </span>
            )}
          </>
        ) : (
          <span className="text-neutral-500">
            {t("Pas débloqué : c'est une évolution (on peut la reprendre après l'avoir utilisé).")}
          </span>
        )}
      </p>

      <SectionTitle>{t("Création")}</SectionTitle>
      {sheet.creation.problems.length === 0 ? (
        <p className="text-sm text-green-700">{t("Tout est en place.")}</p>
      ) : (
        <ul className="list-disc pl-5 text-sm text-amber-800">
          {sheet.creation.problems.map((problem, index) => (
            <li key={index}>{problemText(problem)}</li>
          ))}
        </ul>
      )}
      {sheet.warnings.some((warning) => warning.code === "stat-max") && (
        <p className="mt-1 text-sm text-amber-800">
          {t("Une caractéristique dépasse son maximum (+2 par les évolutions, +3 en tout).")}
        </p>
      )}
    </>
  );
}
