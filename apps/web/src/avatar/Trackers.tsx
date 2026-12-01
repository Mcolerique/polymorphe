/**
 * Le haut de la fiche, ce qui bouge pendant une séance : jauge d'équilibre,
 * fatigue, états et statuts.
 */
import {
  BALANCE_LIMIT,
  CONDITION_IDS,
  CONDITIONS,
  FATIGUE_MAX,
  NEGATIVE_STATUSES,
  POSITIVE_STATUSES,
  type Status,
} from "@polymorphe/avatar";
import { localize } from "../i18n.ts";
import { Button, Card, cx, SectionTitle } from "../ui.tsx";
import { useAvatarSheet } from "./context.ts";
import { BASIC_MOVE_NAMES, CONDITION_CLEARING, CONDITION_NAMES, STATUS_NAMES } from "./labels.ts";
import { t } from "../translate.ts";

/** Une valeur signée : +2, 0, −1. */
const signed = (value: number) => (value > 0 ? `+${value}` : value < 0 ? `−${-value}` : "0");

/**
 * Jauge d'équilibre : sept cases de +3 (premier principe) à −3 (second). Le
 * centre est encadré, l'indicateur rempli. Cliquer une case y place
 * l'indicateur ; les boutons centrent et décentrent d'un cran.
 */
function Balance() {
  const { sheet, dispatch } = useAvatarSheet();
  const [first, second] = sheet.principles;
  const { value, center } = sheet.balance;
  // De gauche à droite : du premier principe (+3) au second (−3).
  const positions = Array.from({ length: BALANCE_LIMIT * 2 + 1 }, (_, i) => BALANCE_LIMIT - i);

  return (
    <Card>
      <SectionTitle
        aside={
          <span className="flex gap-1">
            <Button
              className="py-0 text-xs"
              disabled={value === center}
              title={t("Un cran vers le centre")}
              onClick={() => dispatch({ type: "centerBalance" })}
            >
              {t("Centrer")}
            </Button>
            <Button
              className="py-0 text-xs"
              title={t("Un cran vers {0}", [localize(first.name)])}
              onClick={() => dispatch({ type: "shiftBalance", amount: 1 })}
            >
              ← {localize(first.name)}
            </Button>
            <Button
              className="py-0 text-xs"
              title={t("Un cran vers {0}", [localize(second.name)])}
              onClick={() => dispatch({ type: "shiftBalance", amount: -1 })}
            >
              {localize(second.name)} →
            </Button>
          </span>
        }
      >
        {t("Équilibre")}
      </SectionTitle>
      <div className="flex items-center gap-2">
        <span className="w-24 text-right text-sm font-medium">
          {localize(first.name)}{" "}
          <span className="text-neutral-500 tabular-nums">{signed(first.value)}</span>
        </span>
        <div role="radiogroup" aria-label={t("Jauge d'équilibre")} className="flex flex-1 gap-1">
          {positions.map((position) => (
            <button
              key={position}
              type="button"
              role="radio"
              aria-checked={position === value}
              aria-label={t("Équilibre {0} {1}{2}", [
                signed(position),
                localize(first.name),
                position === center ? t(" (centre)") : "",
              ])}
              title={position === center ? t("Centre") : undefined}
              onClick={() => dispatch({ type: "setBalance", value: position })}
              className={cx(
                "h-8 flex-1 rounded border-2 text-xs tabular-nums",
                position === center ? "border-neutral-900" : "border-neutral-200",
                position === value ? "bg-neutral-900 text-white" : "bg-white hover:bg-neutral-100",
              )}
            >
              {Math.abs(position)}
            </button>
          ))}
        </div>
        <span className="w-24 text-sm font-medium">
          <span className="text-neutral-500 tabular-nums">{signed(second.value)}</span>{" "}
          {localize(second.name)}
        </span>
      </div>
      <p className="mt-1 flex items-center justify-between text-xs text-neutral-500">
        <span>{t("Le centre est encadré. Cliquer une case y place l'indicateur.")}</span>
        <span className="flex items-center gap-1">
          {t("Centre")}
          <Button
            variant="ghost"
            className="px-1 py-0 text-xs"
            aria-label={t("Décaler le centre vers {0}", [localize(first.name)])}
            disabled={center >= BALANCE_LIMIT}
            onClick={() => dispatch({ type: "setCenter", value: center + 1 })}
          >
            ←
          </Button>
          <Button
            variant="ghost"
            className="px-1 py-0 text-xs"
            aria-label={t("Décaler le centre vers {0}", [localize(second.name)])}
            disabled={center <= -BALANCE_LIMIT}
            onClick={() => dispatch({ type: "setCenter", value: center - 1 })}
          >
            →
          </Button>
        </span>
      </p>
      {sheet.balanceLost && (
        <div className="mt-2 flex items-center justify-between gap-2 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">
          <span>
            {t(
              "Équilibre perdu : le personnage perd le contrôle (manœuvre « perdre l'équilibre »).",
            )}
          </span>
          <Button onClick={() => dispatch({ type: "regainBalance" })}>
            {t("Reprendre le contrôle")}
          </Button>
        </div>
      )}
    </Card>
  );
}

/** Cinq cases de fatigue : cliquer une case coche jusqu'à elle, ou décoche. */
function Fatigue() {
  const { character, dispatch } = useAvatarSheet();
  const fatigue = character.state.fatigue;
  return (
    <Card>
      <SectionTitle aside={`${fatigue} / ${FATIGUE_MAX}`}>{t("Fatigue")}</SectionTitle>
      <div className="flex gap-1">
        {Array.from({ length: FATIGUE_MAX }, (_, index) => {
          const marked = index < fatigue;
          return (
            <button
              key={index}
              type="button"
              aria-label={t("Fatigue {0} sur {1} : {2}", [
                index + 1,
                FATIGUE_MAX,
                marked ? t("cochée") : t("libre"),
              ])}
              onClick={() => dispatch({ type: "setFatigue", value: marked ? index : index + 1 })}
              className={cx(
                "h-7 flex-1 rounded border-2 transition-colors",
                marked
                  ? "border-neutral-900 bg-neutral-900"
                  : "border-neutral-300 bg-white hover:bg-neutral-100",
              )}
            />
          );
        })}
      </div>
      {fatigue === FATIGUE_MAX && (
        <p className="mt-1 text-xs text-red-700">
          {t("Toutes les cases sont cochées : toute nouvelle fatigue imposée devient un état.")}
        </p>
      )}
    </Card>
  );
}

/** Les cinq états, leurs malus et la façon de les effacer. */
function Conditions() {
  const { character, dispatch } = useAvatarSheet();
  return (
    <Card>
      <SectionTitle>{t("États")}</SectionTitle>
      <ul className="flex flex-col gap-1 text-sm">
        {CONDITION_IDS.map((condition) => {
          const active = character.state.conditions.includes(condition);
          return (
            <li key={condition}>
              <label className="flex items-start gap-2">
                <input
                  type="checkbox"
                  className="mt-1"
                  checked={active}
                  onChange={(event) =>
                    dispatch({ type: "setCondition", condition, active: event.target.checked })
                  }
                />
                <span>
                  <span className={cx("font-medium", active && "text-red-800")}>
                    {CONDITION_NAMES[condition]}
                  </span>
                  <span className="block text-xs text-neutral-500">
                    {t("−2 pour")}{" "}
                    {CONDITIONS[condition]
                      .map((move) => BASIC_MOVE_NAMES[move].toLowerCase())
                      .join(t(" et "))}
                    {active && t(" · pour l'effacer : {0}", [CONDITION_CLEARING[condition]])}
                  </span>
                </span>
              </label>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

/** Les statuts de combat, positifs et négatifs. */
function Statuses() {
  const { character, dispatch } = useAvatarSheet();
  const toggle = (status: Status) => (
    <label key={status} className="flex items-center gap-2 text-sm">
      <input
        type="checkbox"
        checked={character.state.statuses.includes(status)}
        onChange={(event) => dispatch({ type: "setStatus", status, active: event.target.checked })}
      />
      {STATUS_NAMES[status]}
    </label>
  );
  return (
    <Card>
      <SectionTitle
        aside={
          <Button
            variant="ghost"
            className="py-0 text-xs"
            disabled={character.state.statuses.length === 0}
            onClick={() => dispatch({ type: "clearStatuses" })}
          >
            {t("Tout retirer")}
          </Button>
        }
      >
        {t("Statuts")}
      </SectionTitle>
      <div className="grid grid-cols-2 gap-x-3">
        <div>
          <p className="text-xs text-neutral-500">{t("Positifs")}</p>
          {POSITIVE_STATUSES.map(toggle)}
        </div>
        <div>
          <p className="text-xs text-neutral-500">{t("Négatifs")}</p>
          {NEGATIVE_STATUSES.map(toggle)}
        </div>
      </div>
    </Card>
  );
}

export function Trackers() {
  // Deux colonnes de hauteur voisine : équilibre, fatigue et statuts d'un côté,
  // les états (plus longs à lire) de l'autre.
  return (
    <div className="grid grid-cols-1 items-start gap-3 lg:grid-cols-[2fr_1fr]">
      <div className="flex flex-col gap-3">
        <Balance />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Fatigue />
          <Statuses />
        </div>
      </div>
      <Conditions />
    </div>
  );
}
