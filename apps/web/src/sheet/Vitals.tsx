import { useState } from "react";
import type { Computed } from "@polymorphe/core";
import { feetToMeters, signed } from "../i18n.ts";
import { Button, Card, CommitNumber, cx } from "../ui.tsx";
import { useSheet } from "./context.ts";
import { Value } from "./Value.tsx";
import { t } from "../translate.ts";

/** Une valeur vitale : un libellé et un grand nombre cliquable. */
function Stat({
  label,
  computed,
  target,
  format,
}: {
  label: string;
  computed: Computed;
  /** Absent : la valeur ne peut pas être forcée depuis la fiche. */
  target?: string;
  format?: (value: number) => string;
}) {
  return (
    <Card>
      <p className="text-xs text-neutral-500">{label}</p>
      <Value
        computed={computed}
        target={target}
        label={label}
        format={format}
        className="-ml-1 text-2xl font-semibold"
      />
    </Card>
  );
}

/** Points de vie : jauge, dégâts et soins d'un montant choisi, PV temporaires. */
function HitPoints() {
  const { character, sheet, dispatch } = useSheet();
  const [amount, setAmount] = useState(1);
  const { current, temp } = character.state.hp;
  const max = sheet.hpMax.total;
  const ratio = max > 0 ? Math.min(current / max, 1) : 0;

  return (
    <Card>
      <div className="flex items-baseline justify-between">
        <p className="text-xs text-neutral-500">{t("Points de vie")}</p>
        <label className="flex items-center gap-1 text-xs text-neutral-500">
          {t("temporaires")}
          <CommitNumber
            aria-label={t("Points de vie temporaires")}
            className="w-12 py-0"
            min={0}
            value={temp}
            onCommit={(value) => dispatch({ type: "setTempHp", amount: value })}
          />
        </label>
      </div>
      <div className="flex items-center gap-2">
        <span className="text-2xl font-semibold tabular-nums">{current}</span>
        <span className="text-sm text-neutral-500">
          /{" "}
          <Value
            computed={sheet.hpMax}
            target="hp"
            label={t("Points de vie maximum")}
            className="px-0"
          />
        </span>
        <span className="ml-auto flex items-center gap-1">
          <Button
            aria-label={t("Subir {0} dégâts", [amount])}
            onClick={() => dispatch({ type: "takeDamage", amount })}
          >
            −
          </Button>
          <CommitNumber
            aria-label={t("Montant de dégâts ou de soins")}
            className="w-14"
            min={0}
            value={amount}
            onCommit={(value) => setAmount(Math.max(value, 0))}
          />
          <Button
            aria-label={t("Soigner {0}", [amount])}
            onClick={() => dispatch({ type: "heal", amount })}
          >
            +
          </Button>
        </span>
      </div>
      <div className="mt-2 h-1.5 rounded-full bg-neutral-200">
        <div
          className={cx(
            "h-1.5 rounded-full transition-all",
            ratio > 0.5 ? "bg-green-600" : ratio > 0.25 ? "bg-amber-500" : "bg-red-600",
          )}
          style={{ width: `${ratio * 100}%` }}
        />
      </div>
    </Card>
  );
}

/** Ligne des valeurs vitales, toujours visible en haut de la fiche. */
export function Vitals() {
  const { sheet } = useSheet();
  // Le bonus de maîtrise ne dépend que du niveau : pas de détail ni de valeur forcée.
  return (
    <div className="grid grid-cols-[2.4fr_repeat(5,minmax(0,1fr))] gap-3">
      <HitPoints />
      <Stat label={t("Classe d'armure")} computed={sheet.ac} target="ac" />
      <Stat
        label={t("Initiative")}
        computed={sheet.initiative}
        target="initiative"
        format={signed}
      />
      {/* La vitesse est stockée en pieds et affichée en mètres : la forcer ici prêterait à confusion. */}
      <Stat
        label={t("Vitesse")}
        computed={sheet.speed}
        format={(feet) => `${feetToMeters(feet)} m`}
      />
      <Card>
        <p className="text-xs text-neutral-500">{t("Maîtrise")}</p>
        <p className="text-2xl font-semibold tabular-nums">{signed(sheet.proficiencyBonus)}</p>
      </Card>
      <Stat
        label={t("Perception passive")}
        computed={sheet.passivePerception}
        target="passive:perception"
      />
    </div>
  );
}
