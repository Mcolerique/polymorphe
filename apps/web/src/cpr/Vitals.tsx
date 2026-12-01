/**
 * Haut de la fiche : PS, Humanité, Chance, sauvegarde contre la mort,
 * initiative et PA. Toujours visible.
 */
import type { Computed } from "@polymorphe/core";
import { Button, Card, CommitNumber, cx } from "../ui.tsx";
import { useCprSheet } from "./context.ts";
import { Value } from "./Value.tsx";
import { t } from "../translate.ts";

/** Jauge horizontale, de la couleur de la gravité. */
function Gauge({ value, max }: { value: number; max: number }) {
  const ratio = max > 0 ? Math.min(Math.max(value / max, 0), 1) : 0;
  return (
    <div className="mt-2 h-1.5 rounded-full bg-neutral-200">
      <div
        className={cx(
          "h-1.5 rounded-full transition-all",
          ratio > 0.5 ? "bg-green-600" : ratio > 0.25 ? "bg-amber-500" : "bg-red-600",
        )}
        style={{ width: `${ratio * 100}%` }}
      />
    </div>
  );
}

/** Points de santé : valeur actuelle modifiable, maximum, blessure grave et jauge. */
function HitPoints() {
  const { character, sheet, dispatch } = useCprSheet();
  const current = character.state.hp;
  const wounded = current < sheet.hp.seriouslyWounded;
  return (
    <Card>
      <div className="flex items-baseline justify-between">
        <p className="text-xs text-neutral-500">{t("Points de santé")}</p>
        <p className="text-xs text-neutral-500">
          {t("Blessure grave sous")} {sheet.hp.seriouslyWounded}
        </p>
      </div>
      <div className="flex items-center gap-2">
        {/* Les PS peuvent descendre sous 0 : pas de minimum. */}
        <CommitNumber
          aria-label={t("Points de santé actuels")}
          className="w-20 py-0 text-2xl font-semibold"
          max={sheet.hp.max.total}
          value={current}
          onCommit={(value) => dispatch({ type: "setHp", value })}
        />
        <span className="text-sm text-neutral-500">
          / <Value computed={sheet.hp.max} target="hp" label={t("PS maximum")} className="px-0" />
        </span>
      </div>
      <Gauge value={current} max={sheet.hp.max.total} />
      {wounded && current > 0 && (
        <p className="mt-1 text-xs text-red-700">
          {t("Blessure grave : −2 à toutes les actions.")}
        </p>
      )}
      {current <= 0 && (
        <p className="mt-1 text-xs text-red-700">
          {t("Mortellement blessé : sauvegarde contre la mort à chaque tour.")}
        </p>
      )}
    </Card>
  );
}

/**
 * Humanité : actuelle (modifiable) sur maximum. Changer la valeur enregistre
 * l'écart comme une perte (événement traumatisant) ou un gain (thérapie).
 */
function Humanity() {
  const { sheet, dispatch } = useCprSheet();
  const { current, max } = sheet.humanity;
  return (
    <Card>
      <p className="text-xs text-neutral-500">{t("Humanité")}</p>
      <div className="flex items-center gap-2">
        <CommitNumber
          aria-label={t("Humanité actuelle")}
          className="w-20 py-0 text-2xl font-semibold"
          max={max.total}
          value={current.total}
          onCommit={(value) => dispatch({ type: "changeHumanity", amount: value - current.total })}
        />
        <span className="text-sm text-neutral-500">
          /{" "}
          <Value computed={max} target="humanity" label={t("Humanité maximum")} className="px-0" />
        </span>
      </div>
      <Gauge value={current.total} max={max.total} />
    </Card>
  );
}

/** Une valeur vitale simple : un libellé et un grand nombre cliquable. */
function Stat({ label, computed, target }: { label: string; computed: Computed; target?: string }) {
  return (
    <Card>
      <p className="text-xs text-neutral-500">{label}</p>
      <Value
        computed={computed}
        target={target}
        label={label}
        className="-ml-1 text-2xl font-semibold"
      />
    </Card>
  );
}

/** Chance : points restants pour la session. */
function Luck() {
  const { sheet, dispatch } = useCprSheet();
  return (
    <Card>
      <p className="text-xs text-neutral-500">{t("Chance")}</p>
      <div className="flex items-center gap-1">
        <span className="text-2xl font-semibold tabular-nums">{sheet.luck.current}</span>
        <span className="text-sm text-neutral-500">/ {sheet.luck.max}</span>
        <Button
          className="ml-auto"
          aria-label={t("Dépenser 1 point de Chance")}
          disabled={sheet.luck.current === 0}
          onClick={() => dispatch({ type: "spendLuck", amount: 1 })}
        >
          −1
        </Button>
      </div>
    </Card>
  );
}

/** Ligne des valeurs vitales. */
export function Vitals() {
  const { sheet } = useCprSheet();
  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-[2fr_2fr_repeat(4,minmax(0,1fr))]">
      <HitPoints />
      <Humanity />
      <Luck />
      <Stat label={t("Sauvegarde contre la mort")} computed={sheet.deathSave} target="death-save" />
      <Stat label={t("Initiative (RÉF + 1d10)")} computed={sheet.initiative} target="initiative" />
      <Card>
        <p className="text-xs text-neutral-500">{t("PA tête / corps")}</p>
        <p className="-ml-1 text-2xl font-semibold">
          <Value computed={sheet.armor.head.sp} target="armor:head" label={t("PA de la tête")} />
          <span className="text-neutral-400">/</span>
          <Value computed={sheet.armor.body.sp} target="armor:body" label={t("PA du corps")} />
        </p>
      </Card>
    </div>
  );
}
