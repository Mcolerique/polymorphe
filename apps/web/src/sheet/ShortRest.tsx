import { useState } from "react";
import { humanize, localize, RESOURCE_NAMES, signed } from "../i18n.ts";
import { Button, Card } from "../ui.tsx";
import { useSheet } from "./context.ts";
import { t } from "../translate.ts";

/**
 * Panneau du repos court. Un repos court ne remet presque rien à neuf tout
 * seul : on y dépense des dés de vie pour se soigner, et quelques ressources
 * se rechargent. Le panneau montre les deux, pour que le repos ne passe pas
 * inaperçu.
 */
export function ShortRest({ onClose }: { onClose(): void }) {
  const { character, sheet, dispatch } = useSheet();
  // Journal des dés lancés pendant ce repos.
  const [rolls, setRolls] = useState<string[]>([]);
  const { state } = character;
  const con = sheet.abilities.con.modifier;
  const missing = sheet.hpMax.total - state.hp.current;

  /** Dépense un dé de vie, le lance et soigne du résultat plus la Constitution. */
  const rollHitDie = (die: string) => {
    const sides = Number(die.slice(1));
    const roll = 1 + Math.floor(Math.random() * sides);
    const healed = Math.max(roll + con, 0);
    dispatch({ type: "spendHitDie", die });
    dispatch({ type: "heal", amount: healed });
    setRolls((previous) => [
      ...previous,
      t("{0} : {1} {2} = {3} PV récupérés", [die, roll, signed(con), healed]),
    ]);
  };

  // Ce que la fin du repos va recharger.
  const recharged = sheet.resources
    .filter((resource) => resource.recharge === "short_rest" && state.resourcesUsed[resource.id])
    .map(
      (resource) => localize(resource.name) || RESOURCE_NAMES[resource.id] || humanize(resource.id),
    );
  if (state.pactSlotsUsed > 0) recharged.push(t("Emplacements de magie de pacte"));

  return (
    <Card className="border-neutral-400">
      <div className="flex items-start justify-between gap-3">
        <h2 className="font-semibold">{t("Repos court")}</h2>
        <Button variant="ghost" onClick={onClose} aria-label={t("Fermer le repos court")}>
          {t("Fermer")}
        </Button>
      </div>

      <div className="grid grid-cols-1 gap-4 text-sm md:grid-cols-2">
        <div>
          <p className="text-xs font-semibold tracking-wide text-neutral-500 uppercase">
            {t("Dés de vie")}
          </p>
          <p className="text-xs text-neutral-500">
            {t("Chaque dé dépensé rend son résultat plus votre modificateur de Constitution (")}
            {signed(con)}
            {t("). Il vous manque")} {missing} {t("PV.")}
          </p>
          <ul className="mt-1">
            {Object.entries(sheet.hitDice).map(([die, total]) => {
              const remaining = total - (state.hitDiceUsed[die] ?? 0);
              return (
                <li key={die} className="flex items-center justify-between py-0.5">
                  <span>
                    {die}{" "}
                    <span className="text-xs text-neutral-500">
                      {remaining} {t("sur")} {total} {t("disponibles")}
                    </span>
                  </span>
                  <Button onClick={() => rollHitDie(die)} disabled={remaining === 0}>
                    {t("Lancer 1")}
                    {die} {signed(con)}
                  </Button>
                </li>
              );
            })}
            {Object.keys(sheet.hitDice).length === 0 && (
              <li className="text-neutral-500">
                {t("Ce personnage n'a pas encore de dés de vie.")}
              </li>
            )}
          </ul>
          <ul className="mt-1 text-xs text-neutral-600" aria-live="polite">
            {rolls.map((roll, index) => (
              <li key={index}>{roll}</li>
            ))}
          </ul>
        </div>

        <div>
          <p className="text-xs font-semibold tracking-wide text-neutral-500 uppercase">
            {t("Rechargé à la fin du repos")}
          </p>
          {recharged.length > 0 ? (
            <ul className="mt-1">
              {recharged.map((name) => (
                <li key={name}>{name}</li>
              ))}
            </ul>
          ) : (
            <p className="mt-1 text-neutral-500">
              {t("Rien à recharger : aucune ressource de repos court n'est entamée.")}
            </p>
          )}
          <Button
            variant="primary"
            className="mt-3"
            onClick={() => {
              dispatch({ type: "shortRest" });
              onClose();
            }}
          >
            {t("Terminer le repos")}
          </Button>
        </div>
      </div>
    </Card>
  );
}
