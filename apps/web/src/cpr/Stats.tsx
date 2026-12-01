/**
 * Les dix CARAC. En création, la valeur de base se saisit directement et le
 * total des points s'affiche face aux 62 de la « Formule complète ».
 */
import { CREATION, STATS } from "@polymorphe/cpr";
import { Card, CommitNumber, cx, SectionTitle } from "../ui.tsx";
import { useCprSheet } from "./context.ts";
import { STAT_NAMES } from "./labels.ts";
import { Value } from "./Value.tsx";
import { t } from "../translate.ts";

export function Stats() {
  const { character, sheet, dispatch, mode, budgets } = useCprSheet();
  const points = sheet.creation.statPoints;
  const budget = budgets?.stats ?? CREATION.statPoints;
  return (
    <Card>
      <SectionTitle
        aside={
          mode === "creation" && (
            <span className={cx(points !== budget && "text-amber-700")}>
              {points} / {budget} {t("points")}
            </span>
          )
        }
      >
        {t("Caractéristiques")}
      </SectionTitle>
      <div className="grid grid-cols-5 gap-2">
        {STATS.map((stat) => {
          const name = STAT_NAMES[stat];
          const base = character.stats[stat];
          // En création, une CARAC hors de 2 à 8 est signalée sans être refusée.
          const outOfRange = base < CREATION.statMin || base > CREATION.statMax;
          return (
            <div
              key={stat}
              className="flex flex-col items-center rounded-lg border border-neutral-200 py-1"
            >
              <abbr
                title={name.long}
                className="text-xs font-semibold text-neutral-500 no-underline"
              >
                {name.short}
              </abbr>
              <Value
                computed={sheet.stats[stat]}
                target={`stat:${stat}`}
                label={name.long}
                className="text-xl font-semibold"
              />
              {mode === "creation" && (
                <CommitNumber
                  live
                  aria-label={t("{0} de base", [name.long])}
                  className={cx("w-12 py-0 text-xs", outOfRange && "border-amber-500")}
                  min={1}
                  max={10}
                  value={base}
                  onCommit={(value) => dispatch({ type: "setStat", stat, value })}
                />
              )}
            </div>
          );
        })}
      </div>
    </Card>
  );
}
