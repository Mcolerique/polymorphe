import {
  ABILITIES,
  SKILL_ABILITIES,
  SKILLS,
  type Ability,
  type ProficiencyLevel,
} from "@polymorphe/dnd5e";
import { ABILITY_NAMES, PROFICIENCY_NAMES, signed, SKILL_NAMES } from "../i18n.ts";
import { Card, cx } from "../ui.tsx";
import { useSheet } from "./context.ts";
import { Value } from "./Value.tsx";
import { t } from "../translate.ts";

/** Pastille de maîtrise : vide, à moitié, pleine, ou colorée pour l'expertise. */
function ProficiencyDot({ level }: { level: ProficiencyLevel }) {
  return (
    <span
      title={PROFICIENCY_NAMES[level]}
      aria-label={PROFICIENCY_NAMES[level]}
      role="img"
      className={cx(
        "inline-block h-2.5 w-2.5 shrink-0 rounded-full border",
        level === "none" && "border-line-strong",
        level === "half" && "border-focus bg-track",
        level === "full" && "border-accent bg-accent",
        level === "expertise" && "border-info bg-info",
      )}
    />
  );
}

/** Une caractéristique, avec sa sauvegarde et les compétences qui en dépendent. */
function AbilityCard({ ability }: { ability: Ability }) {
  const { sheet } = useSheet();
  const { score, modifier } = sheet.abilities[ability];
  const save = sheet.saves[ability];
  const skills = SKILLS.filter((skill) => SKILL_ABILITIES[skill] === ability).sort((a, b) =>
    SKILL_NAMES[a].localeCompare(SKILL_NAMES[b], "fr"),
  );

  return (
    <Card>
      <div className="mb-1 flex items-baseline justify-between">
        <h3 className="pm-display font-semibold">{ABILITY_NAMES[ability]}</h3>
        <span className="flex items-baseline gap-1">
          <Value
            computed={score}
            target={`ability:${ability}`}
            label={ABILITY_NAMES[ability]}
            className="text-xs text-muted"
          />
          <span className="font-numeric text-xl font-semibold tabular-nums">
            {signed(modifier)}
          </span>
        </span>
      </div>
      <ul className="text-sm">
        <li className="flex items-center gap-2 py-0.5">
          <ProficiencyDot level={save.proficient ? "full" : "none"} />
          <span className="flex-1">{t("Sauvegarde")}</span>
          <Value
            computed={save.bonus}
            target={`save:${ability}`}
            label={t("Sauvegarde de {0}", [ABILITY_NAMES[ability]])}
            format={signed}
          />
        </li>
        {skills.map((skill) => (
          <li key={skill} className="flex items-center gap-2 py-0.5">
            <ProficiencyDot level={sheet.skills[skill].proficiency} />
            <span className="flex-1">{SKILL_NAMES[skill]}</span>
            <Value
              computed={sheet.skills[skill].bonus}
              target={`skill:${skill}`}
              label={SKILL_NAMES[skill]}
              format={signed}
            />
          </li>
        ))}
      </ul>
    </Card>
  );
}

/** Les six caractéristiques, chacune avec ce qui en dépend. */
export function Abilities() {
  return (
    // Deux colonnes où les cartes s'empilent sans trou, quelle que soit leur hauteur.
    <div className="columns-1 gap-3 min-[480px]:columns-2">
      {ABILITIES.map((ability) => (
        <div key={ability} className="mb-3 break-inside-avoid">
          <AbilityCard ability={ability} />
        </div>
      ))}
    </div>
  );
}
