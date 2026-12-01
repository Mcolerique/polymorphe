/**
 * Éditeur guidé d'effets : chaque effet se décrit par des listes et des
 * champs, sans connaître le format du contenu.
 */
import { isValidFormula } from "@polymorphe/core";
import { ABILITIES, SKILLS, type Effect } from "@polymorphe/dnd5e";
import {
  ABILITY_NAMES,
  CATEGORY_NAMES,
  DAMAGE_TYPES,
  LANGUAGE_NAMES,
  RECHARGE_NAMES,
  SKILL_NAMES,
} from "../i18n.ts";
import { Button, Select } from "../ui.tsx";
import { t } from "../translate.ts";

/** Valeurs chiffrées qu'un bonus peut viser. */
export const BONUS_TARGETS = [
  { value: "ac", label: t("Classe d'armure") },
  { value: "hp", label: t("Points de vie maximum") },
  { value: "speed", label: t("Vitesse (en pieds)") },
  { value: "initiative", label: t("Initiative") },
  { value: "attack", label: t("Attaque des armes") },
  { value: "damage", label: t("Dégâts des armes") },
  { value: "spell-dc", label: t("DD des sorts") },
  { value: "spell-attack", label: t("Attaque des sorts") },
  { value: "passive:perception", label: t("Perception passive") },
  ...ABILITIES.map((ability) => ({
    value: `ability:${ability}`,
    label: t("Score de {0}", [ABILITY_NAMES[ability]]),
  })),
  ...ABILITIES.map((ability) => ({
    value: `save:${ability}`,
    label: t("Sauvegarde de {0}", [ABILITY_NAMES[ability]]),
  })),
  ...SKILLS.map((skill) => ({ value: `skill:${skill}`, label: SKILL_NAMES[skill] })),
];

/** Maîtrises proposées. Les outils se saisissent librement. */
const PROFICIENCY_TARGETS = [
  ...SKILLS.map((skill) => ({
    value: `skill:${skill}`,
    label: t("Compétence : {0}", [SKILL_NAMES[skill]]),
  })),
  ...ABILITIES.map((ability) => ({
    value: `save:${ability}`,
    label: t("Sauvegarde : {0}", [ABILITY_NAMES[ability]]),
  })),
  ...["simple", "martial"].map((category) => ({
    value: `weapon:${category}`,
    label: CATEGORY_NAMES[category] ?? category,
  })),
  ...["light", "medium", "heavy", "shield"].map((category) => ({
    value: `armor:${category}`,
    label: CATEGORY_NAMES[category] ?? category,
  })),
];

export const CONDITIONS = [
  { value: "", label: t("Toujours") },
  { value: "attuned", label: t("Si harmonisé") },
  { value: "armor", label: t("En armure") },
  { value: "no_armor", label: t("Sans armure") },
  { value: "no_shield", label: t("Sans bouclier") },
  { value: "no_armor_or_shield", label: t("Ni armure ni bouclier") },
];

const KINDS = [
  { value: "bonus", label: t("Bonus") },
  { value: "base", label: t("Valeur de base") },
  { value: "proficiency", label: t("Maîtrise") },
  { value: "grant", label: t("Langue, résistance, sens") },
  { value: "resource", label: t("Ressource limitée") },
];

const GRANT_KINDS = [
  { value: "language", label: t("Langue") },
  { value: "resistance", label: t("Résistance") },
  { value: "immunity", label: t("Immunité") },
  { value: "sense", label: t("Sens") },
];

/** Un effet vide du type demandé. */
function blank(type: string): Effect {
  switch (type) {
    case "base":
      return { type: "base", target: "ac", value: "10 + mod.dex" };
    case "proficiency":
      return { type: "proficiency", target: "skill:perception", level: "full" };
    case "grant":
      return { type: "grant", kind: "language", value: "common" };
    case "resource":
      return {
        type: "resource",
        id: `resource-${Math.random().toString(36).slice(2, 8)}`,
        name: { en: "", fr: "" },
        max: "1",
        recharge: "long_rest",
        pool: false,
      };
    default:
      return { type: "bonus", target: "ac", value: "1" };
  }
}

/** Les problèmes d'une liste d'effets, à afficher avant l'enregistrement. */
export function effectProblems(effects: readonly Effect[]): string[] {
  return effects.flatMap((effect, index) => {
    const label = t("Effet {0}", [index + 1]);
    if ((effect.type === "bonus" || effect.type === "base") && !isValidFormula(effect.value)) {
      return [
        t("{0} : la valeur doit être un nombre ou une formule (2, mod.cha, 10 + mod.dex).", [
          label,
        ]),
      ];
    }
    if (effect.type === "resource" && !isValidFormula(effect.max)) {
      return [t("{0} : le maximum doit être un nombre ou une formule.", [label])];
    }
    if (effect.type === "resource" && !(effect.name?.fr || effect.name?.en)) {
      return [t("{0} : donnez un nom à la ressource.", [label])];
    }
    if (effect.type === "proficiency" && !effect.target.includes(":")) {
      return [t("{0} : choisissez une maîtrise.", [label])];
    }
    return [];
  });
}

const field = "rounded-field border border-line-strong px-2 py-1 text-sm";

/** Un effet : son type, puis les champs propres à ce type. */
function EffectRow({
  effect,
  onChange,
  forItem,
}: {
  effect: Effect;
  onChange(effect: Effect): void;
  forItem: boolean;
}) {
  const when = "when" in effect ? (effect.when ?? "") : "";
  const setWhen = (value: string) =>
    onChange({
      ...effect,
      when: value ? (value as NonNullable<typeof effect.when>) : undefined,
    } as Effect);
  const condition = (
    <Select
      aria-label={t("Condition")}
      value={when}
      onChange={setWhen}
      // « Si harmonisé » n'a de sens que pour un objet. Une valeur déjà
      // présente reste affichée pour ne pas la perdre en silence.
      options={CONDITIONS.filter(
        (option) => forItem || option.value !== "attuned" || when === "attuned",
      )}
    />
  );

  switch (effect.type) {
    case "bonus":
    case "base":
      return (
        <>
          <Select
            aria-label={t("Cible")}
            value={effect.target}
            onChange={(target) => onChange({ ...effect, target })}
            options={
              effect.type === "base"
                ? [
                    { value: "ac", label: t("Classe d'armure") },
                    { value: "speed", label: t("Vitesse (en pieds)") },
                  ]
                : BONUS_TARGETS
            }
          />
          <input
            className={`${field} w-36`}
            aria-label={t("Valeur ou formule")}
            value={effect.value}
            onChange={(event) => onChange({ ...effect, value: event.target.value })}
          />
          {condition}
        </>
      );

    case "proficiency": {
      const known = PROFICIENCY_TARGETS.some((option) => option.value === effect.target);
      return (
        <>
          <Select
            aria-label={t("Maîtrise")}
            value={known ? effect.target : "tool:"}
            onChange={(target) => onChange({ ...effect, target })}
            options={[...PROFICIENCY_TARGETS, { value: "tool:", label: t("Outil ou instrument…") }]}
          />
          {!known && (
            <input
              className={`${field} w-40`}
              aria-label={t("Nom de l'outil")}
              placeholder={t("luth, outils de voleur…")}
              value={effect.target.replace(/^tool:/, "")}
              onChange={(event) =>
                onChange({
                  ...effect,
                  target: `tool:${event.target.value.trim().toLowerCase().replaceAll(" ", "-")}`,
                })
              }
            />
          )}
          <Select
            aria-label={t("Niveau de maîtrise")}
            value={effect.level}
            onChange={(level) => onChange({ ...effect, level: level as typeof effect.level })}
            options={[
              { value: "half", label: t("Demi-maîtrise") },
              { value: "full", label: t("Maîtrise") },
              { value: "expertise", label: t("Expertise") },
            ]}
          />
          {condition}
        </>
      );
    }

    case "grant": {
      const values =
        effect.kind === "language"
          ? Object.entries(LANGUAGE_NAMES)
          : effect.kind === "resistance" || effect.kind === "immunity"
            ? Object.entries(DAMAGE_TYPES)
            : undefined;
      return (
        <>
          <Select
            aria-label={t("Type")}
            value={effect.kind}
            onChange={(kind) =>
              onChange({ ...effect, kind, value: kind === "sense" ? "darkvision-60" : "" })
            }
            options={GRANT_KINDS}
          />
          {values ? (
            <Select
              aria-label={t("Valeur")}
              placeholder={t("À choisir")}
              value={effect.value}
              onChange={(value) => onChange({ ...effect, value })}
              options={values.map(([value, label]) => ({ value, label }))}
            />
          ) : (
            <input
              className={`${field} w-48`}
              aria-label={t("Valeur")}
              value={effect.value}
              onChange={(event) => onChange({ ...effect, value: event.target.value })}
            />
          )}
          {condition}
        </>
      );
    }

    case "resource":
      return (
        <>
          <input
            className={`${field} w-40`}
            aria-label={t("Nom de la ressource")}
            placeholder={t("Nom : Charges")}
            value={effect.name?.fr ?? effect.name?.en ?? ""}
            onChange={(event) =>
              onChange({ ...effect, name: { en: event.target.value, fr: event.target.value } })
            }
          />
          <label className="flex items-center gap-1 text-sm">
            {t("max")}
            <input
              className={`${field} w-28`}
              aria-label={t("Maximum")}
              value={effect.max}
              onChange={(event) => onChange({ ...effect, max: event.target.value })}
            />
          </label>
          <Select
            aria-label={t("Recharge")}
            value={effect.recharge}
            onChange={(recharge) => onChange({ ...effect, recharge })}
            options={Object.entries(RECHARGE_NAMES).map(([value, label]) => ({ value, label }))}
          />
          <label className="flex items-center gap-1 text-sm">
            <input
              type="checkbox"
              checked={effect.pool}
              onChange={(event) => onChange({ ...effect, pool: event.target.checked })}
            />
            {t("réserve de points")}
          </label>
          {condition}
        </>
      );

    default:
      // Effet qui n'a pas de formulaire (mécanique codée) : conservé tel quel.
      return (
        <span className="text-sm text-muted">
          {t("Effet avancé :")} {effect.type}
        </span>
      );
  }
}

/** Liste d'effets modifiable. */
export function EffectsEditor({
  effects,
  onChange,
  forItem = false,
}: {
  effects: readonly Effect[];
  onChange(effects: Effect[]): void;
  /** Vrai pour les effets d'un objet : seuls ceux-là peuvent dépendre de l'harmonisation. */
  forItem?: boolean;
}) {
  const update = (index: number, effect: Effect) =>
    onChange(effects.map((current, position) => (position === index ? effect : current)));

  return (
    <div className="flex flex-col gap-2">
      {effects.length === 0 && (
        <p className="text-sm text-muted">
          {t("Aucun effet : l'élément ne change aucune valeur de la fiche.")}
        </p>
      )}
      {effects.map((effect, index) => (
        <div
          key={index}
          className="flex flex-wrap items-center gap-2 rounded-field bg-surface-2 p-2"
        >
          <Select
            aria-label={t("Type d'effet")}
            value={effect.type}
            onChange={(type) => update(index, blank(type))}
            options={KINDS}
          />
          <EffectRow effect={effect} forItem={forItem} onChange={(next) => update(index, next)} />
          <Button
            variant="ghost"
            className="ml-auto"
            onClick={() => onChange(effects.filter((_, position) => position !== index))}
          >
            {t("Retirer")}
          </Button>
        </div>
      ))}
      <div className="flex flex-wrap items-center gap-3">
        <Button onClick={() => onChange([...effects, blank("bonus")])}>
          {t("Ajouter un effet")}
        </Button>
        <span className="text-xs text-muted">
          {t(
            "Formules : nombres, + − × /, min, max, et variables comme mod.dex, prof, level, class.bard.level.",
          )}
        </span>
      </div>
    </div>
  );
}
