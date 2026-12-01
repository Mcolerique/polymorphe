/**
 * Livret et caractéristiques, puis les manœuvres de base et les approches de
 * combat avec leur bonus (malus des états compris).
 */
import { STATS, type Stat } from "@polymorphe/avatar";
import { localize } from "../i18n.ts";
import { Card, cx, SectionTitle, Select } from "../ui.tsx";
import { useAvatarSheet } from "./context.ts";
import { APPROACH_NAMES, BASIC_MOVE_NAMES, CONDITION_NAMES, STAT_NAMES } from "./labels.ts";
import { Value } from "./Value.tsx";
import { t } from "../translate.ts";

/** Une valeur signée : +2, 0, −1. */
const signed = (value: number) => (value > 0 ? `+${value}` : value < 0 ? `−${-value}` : "0");

/** Choix du livret et du +1 de création. */
function Build() {
  const { character, entries, dispatch } = useAvatarSheet();
  const playbooks = entries
    .filter((entry) => entry.type === "playbook")
    .map((entry) => ({ value: entry.id, label: localize(entry.name) }))
    .sort((a, b) => a.label.localeCompare(b.label, "fr"));
  return (
    <div className="mb-3 flex flex-wrap items-center gap-3 text-sm">
      <label className="flex items-center gap-2">
        {t("Livret")}
        <Select
          aria-label={t("Livret")}
          placeholder={playbooks.length === 0 ? t("Aucun livret dans le workshop") : t("Choisir…")}
          value={character.playbook?.id ?? ""}
          onChange={(id) => {
            const entry = entries.find((candidate) => candidate.id === id);
            if (
              character.playbook &&
              character.moves.some((move) => move.playbook.id === character.playbook?.id) &&
              !window.confirm(t("Changer de livret retire les manœuvres de l'ancien. Continuer ?"))
            ) {
              return;
            }
            dispatch({
              type: "setPlaybook",
              ref: entry ? { id: entry.id, revision: entry.revision } : null,
            });
          }}
          options={playbooks}
        />
      </label>
      <label className="flex items-center gap-2">
        {t("+1 de création")}
        <Select
          aria-label={t("Caractéristique augmentée à la création")}
          placeholder={t("Choisir…")}
          value={character.statBoost ?? ""}
          onChange={(stat) =>
            dispatch({ type: "setStatBoost", stat: (stat || null) as Stat | null })
          }
          options={STATS.map((stat) => ({ value: stat, label: STAT_NAMES[stat] }))}
        />
      </label>
    </div>
  );
}

export function Stats() {
  const { sheet } = useAvatarSheet();
  return (
    <Card>
      <SectionTitle>{t("Caractéristiques")}</SectionTitle>
      <Build />
      <div className="grid grid-cols-4 gap-2">
        {STATS.map((stat) => (
          <div
            key={stat}
            className="flex flex-col items-center rounded-lg border border-neutral-200 py-1"
          >
            <span className="text-xs font-semibold text-neutral-500">{STAT_NAMES[stat]}</span>
            <Value
              computed={sheet.stats[stat]}
              target={`stat:${stat}`}
              label={STAT_NAMES[stat]}
              className="text-xl font-semibold"
            />
          </div>
        ))}
      </div>

      <SectionTitle>{t("Manœuvres de base")}</SectionTitle>
      <ul className="text-sm">
        {sheet.basicMoves.map((line) => (
          <li
            key={line.move}
            className="flex items-center gap-2 border-t border-neutral-100 py-0.5 first:border-t-0"
          >
            <span className="min-w-0 flex-1">
              {BASIC_MOVE_NAMES[line.move]}
              {line.penalizedBy.length > 0 && (
                <span className="text-xs text-red-700">
                  {" "}
                  · {line.penalizedBy.map((condition) => CONDITION_NAMES[condition]).join(", ")}
                </span>
              )}
            </span>
            <span className="w-28 text-right text-xs text-neutral-500">
              {line.stat ? STAT_NAMES[line.stat] : t("principe")}
            </span>
            <span
              className={cx(
                "w-8 text-right font-semibold tabular-nums",
                line.penalizedBy.length > 0 && "text-red-700",
              )}
            >
              {line.bonus
                ? signed(line.bonus.total)
                : line.penalizedBy.length > 0
                  ? signed(-2 * line.penalizedBy.length)
                  : ""}
            </span>
          </li>
        ))}
      </ul>
      <p className="mt-1 text-xs text-neutral-500">
        {t(
          "Les manœuvres d'équilibre se jouent avec la valeur d'un principe ; le nombre indique alors le malus des états.",
        )}
      </p>

      <SectionTitle>{t("Approches de combat")}</SectionTitle>
      <ul className="text-sm">
        {sheet.approaches.map(({ approach, stats, bonus }) => (
          <li key={approach} className="flex items-center gap-2 py-0.5">
            <span className="flex-1">{APPROACH_NAMES[approach]}</span>
            <span className="text-xs text-neutral-500">
              {stats.map((stat) => STAT_NAMES[stat]).join(t(" ou "))}
            </span>
            <span className="w-8 text-right font-semibold tabular-nums">{signed(bonus.total)}</span>
          </li>
        ))}
      </ul>
    </Card>
  );
}
