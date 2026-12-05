import type { Computed } from "@polymorphe/core";
import { feetToMeters, signed } from "../i18n.ts";
import { Card, CommitNumber, cx } from "../ui.tsx";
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
      <p className="text-xs text-muted">{label}</p>
      <Value
        computed={computed}
        target={target}
        label={label}
        format={format}
        className="-ml-1 font-numeric text-2xl font-semibold"
      />
    </Card>
  );
}

/** Points de vie : valeur actuelle modifiable, maximum, PV temporaires et jauge. */
function HitPoints() {
  const { character, sheet, dispatch } = useSheet();
  const { current, temp } = character.state.hp;
  const max = sheet.hpMax.total;
  // Sous 0 PV (règle maison), la jauge reste vide.
  const ratio = max > 0 ? Math.min(Math.max(current / max, 0), 1) : 0;

  return (
    // Sur téléphone, les PV occupent toute la largeur, au-dessus des autres valeurs.
    <Card className="col-span-3 md:col-span-1">
      <div className="flex items-baseline justify-between">
        <p className="text-xs text-muted">{t("Points de vie")}</p>
        <label className="flex items-center gap-1 text-xs text-muted">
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
        <CommitNumber
          aria-label={t("Points de vie actuels")}
          className="w-20 py-0 font-numeric text-2xl font-semibold"
          max={max}
          value={current}
          onCommit={(value) => dispatch({ type: "setHp", value })}
        />
        <span className="text-sm text-muted">
          /{" "}
          <Value
            computed={sheet.hpMax}
            target="hp"
            label={t("Points de vie maximum")}
            className="px-0"
          />
        </span>
      </div>
      <div className="mt-2 h-1.5 rounded-full bg-track">
        <div
          className={cx(
            "h-1.5 rounded-full transition-all",
            ratio > 0.5 ? "pm-gauge bg-gauge" : ratio > 0.25 ? "bg-warn" : "bg-danger",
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
    <div className="grid grid-cols-3 gap-2 md:grid-cols-[2.4fr_repeat(5,minmax(0,1fr))] md:gap-3">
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
        <p className="text-xs text-muted">{t("Maîtrise")}</p>
        <p className="font-numeric text-2xl font-semibold tabular-nums">
          {signed(sheet.proficiencyBonus)}
        </p>
      </Card>
      <Stat
        label={t("Perception passive")}
        computed={sheet.passivePerception}
        target="passive:perception"
      />
    </div>
  );
}
