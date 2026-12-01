import { useState } from "react";
import {
  DAMAGE_TYPES,
  localize,
  RECHARGE_NAMES,
  RESOURCE_NAMES,
  signed,
  WEAPON_PROPERTIES,
  humanize,
} from "../../i18n.ts";
import { Button, CommitNumber, Pips, SectionTitle } from "../../ui.tsx";
import { useSheet } from "../context.ts";
import { Value } from "../Value.tsx";
import { t } from "../../translate.ts";

/** Au-delà de ce maximum, une ressource s'affiche en compteur plutôt qu'en cases. */
const MAX_PIPS = 10;

/**
 * Compteur d'une réserve de points (imposition des mains) : on dépense ou on
 * rend le montant saisi, et le reste s'affiche sous la forme « 5 / 10 ».
 */
function PoolCounter({
  id,
  name,
  remaining,
  max,
}: {
  id: string;
  name: string;
  remaining: number;
  max: number;
}) {
  const { dispatch } = useSheet();
  const [amount, setAmount] = useState(1);
  return (
    <span className="flex items-center gap-1">
      <span className="mr-1 font-semibold tabular-nums">
        {remaining} / {max}
      </span>
      <Button
        aria-label={t("Dépenser {0} : {1}", [amount, name])}
        onClick={() => dispatch({ type: "spendResource", id, amount })}
      >
        −
      </Button>
      <CommitNumber
        aria-label={t("Montant à dépenser ou à rendre : {0}", [name])}
        className="w-14"
        min={0}
        value={amount}
        onCommit={(value) => setAmount(Math.max(value, 0))}
      />
      <Button
        aria-label={t("Rendre {0} : {1}", [amount, name])}
        onClick={() => dispatch({ type: "restoreResource", id, amount })}
      >
        +
      </Button>
    </span>
  );
}

/** Emplacements de sorts, par niveau, et magie de pacte. */
export function SpellSlots() {
  const { character, sheet, dispatch } = useSheet();
  const levels = Object.entries(sheet.spellcasting.slots).map(([level, max]) => ({
    level: Number(level),
    max,
  }));
  const { pact } = sheet.spellcasting;
  if (levels.length === 0 && !pact) return null;

  return (
    <>
      <SectionTitle>{t("Emplacements de sorts")}</SectionTitle>
      <ul className="text-sm">
        {levels.map(({ level, max }) => (
          <li key={level} className="flex items-center justify-between py-0.5">
            <span>
              {t("Niveau")} {level}
            </span>
            <Pips
              label={t("Emplacement de niveau {0}", [level])}
              max={max}
              used={character.state.spellSlotsUsed[String(level)] ?? 0}
              onSpend={() => dispatch({ type: "spendSpellSlot", level })}
              onRestore={() => dispatch({ type: "restoreSpellSlot", level })}
            />
          </li>
        ))}
        {pact && (
          <li className="flex items-center justify-between py-0.5">
            <span>
              {t("Magie de pacte")}{" "}
              <span className="text-xs text-neutral-500">
                {t("niveau")} {pact.slotLevel}
              </span>
            </span>
            <Pips
              label={t("Emplacement de pacte")}
              max={pact.count}
              used={character.state.pactSlotsUsed}
              onSpend={() => dispatch({ type: "spendPactSlot" })}
              onRestore={() => dispatch({ type: "restorePactSlot" })}
            />
          </li>
        )}
      </ul>
    </>
  );
}

/** Onglet de jeu : ce qui sert pendant une partie. */
export function CombatTab() {
  const { character, sheet, dispatch } = useSheet();
  const { state } = character;

  return (
    <div>
      <SectionTitle>{t("Attaques")}</SectionTitle>
      {sheet.attacks.length === 0 ? (
        <p className="text-sm text-neutral-500">{t("Équipez une arme depuis l'inventaire.")}</p>
      ) : (
        <ul className="text-sm">
          {sheet.attacks.map((attack) => (
            <li key={attack.instanceId} className="flex items-center justify-between gap-2 py-0.5">
              <span>
                {localize(attack.name)}{" "}
                <span className="text-xs text-neutral-500">
                  {attack.properties
                    .map((property) => WEAPON_PROPERTIES[property] ?? property)
                    .join(", ")}
                  {!attack.proficient && t(" · sans maîtrise")}
                </span>
              </span>
              <span className="shrink-0">
                <Value
                  computed={attack.attack}
                  label={t("Attaque : {0}", [localize(attack.name)])}
                  format={signed}
                  className="font-semibold"
                />
                {attack.damage && (
                  <>
                    {" · "}
                    {attack.damage.dice}
                    <Value
                      computed={attack.damage.bonus}
                      label={t("Dégâts : {0}", [localize(attack.name)])}
                      format={signed}
                      className="px-0"
                    />{" "}
                    {DAMAGE_TYPES[attack.damage.type] ?? attack.damage.type}
                  </>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}

      <SpellSlots />

      <SectionTitle>{t("Ressources")}</SectionTitle>
      <ul className="text-sm">
        {sheet.resources.map((resource) => {
          const max = resource.max.total;
          const used = state.resourcesUsed[resource.id] ?? 0;
          const name =
            localize(resource.name) || RESOURCE_NAMES[resource.id] || humanize(resource.id);
          const spend = () => dispatch({ type: "spendResource", id: resource.id });
          const restore = () => dispatch({ type: "restoreResource", id: resource.id });
          return (
            <li key={resource.id} className="flex items-center justify-between gap-2 py-0.5">
              <span>
                {name}{" "}
                <span className="text-xs text-neutral-500">
                  {RECHARGE_NAMES[resource.recharge] ?? resource.recharge}
                </span>
              </span>
              {resource.pool ? (
                <PoolCounter name={name} remaining={max - used} max={max} id={resource.id} />
              ) : max <= MAX_PIPS ? (
                <Pips label={name} max={max} used={used} onSpend={spend} onRestore={restore} />
              ) : (
                <span className="flex items-center gap-1 tabular-nums">
                  <Button aria-label={t("Dépenser : {0}", [name])} onClick={spend}>
                    −
                  </Button>
                  {max - used} / {max}
                  <Button aria-label={t("Rendre : {0}", [name])} onClick={restore}>
                    +
                  </Button>
                </span>
              )}
            </li>
          );
        })}
        {Object.entries(sheet.hitDice).map(([die, total]) => {
          const used = state.hitDiceUsed[die] ?? 0;
          return (
            <li key={die} className="flex items-center justify-between gap-2 py-0.5">
              <span>
                {t("Dés de vie")} <span className="text-xs text-neutral-500">{die}</span>
              </span>
              <Pips
                label={t("Dé de vie {0}", [die])}
                max={total}
                used={used}
                onSpend={() => dispatch({ type: "spendHitDie", die })}
                onRestore={() => dispatch({ type: "restoreHitDie", die })}
              />
            </li>
          );
        })}
        <li className="flex items-center justify-between py-0.5">
          <label htmlFor="inspiration">{t("Inspiration")}</label>
          <input
            id="inspiration"
            type="checkbox"
            checked={state.inspiration}
            onChange={(event) => dispatch({ type: "setInspiration", value: event.target.checked })}
          />
        </li>
      </ul>

      {/* Toujours visibles : on doit pouvoir les retrouver sans attendre d'être à 0 PV. */}
      <>
        <SectionTitle>{t("Jets de sauvegarde contre la mort")}</SectionTitle>
        <ul className="text-sm">
          <li className="flex items-center justify-between py-0.5">
            <span>{t("Succès")}</span>
            <Pips
              label={t("Succès")}
              max={3}
              used={state.deathSaves.successes}
              onSpend={() =>
                dispatch({
                  type: "setDeathSaves",
                  ...state.deathSaves,
                  successes: state.deathSaves.successes + 1,
                })
              }
              onRestore={() =>
                dispatch({
                  type: "setDeathSaves",
                  ...state.deathSaves,
                  successes: state.deathSaves.successes - 1,
                })
              }
            />
          </li>
          <li className="flex items-center justify-between py-0.5">
            <span>{t("Échecs")}</span>
            <Pips
              label={t("Échec")}
              max={3}
              used={state.deathSaves.failures}
              onSpend={() =>
                dispatch({
                  type: "setDeathSaves",
                  ...state.deathSaves,
                  failures: state.deathSaves.failures + 1,
                })
              }
              onRestore={() =>
                dispatch({
                  type: "setDeathSaves",
                  ...state.deathSaves,
                  failures: state.deathSaves.failures - 1,
                })
              }
            />
          </li>
        </ul>
      </>
    </div>
  );
}
