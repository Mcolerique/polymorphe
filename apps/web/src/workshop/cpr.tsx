/**
 * Le workshop de Cyberpunk RED : armes, armures, cyberimplants et équipement.
 *
 * Aucun contenu du livre n'est livré avec l'application : tout ce qui sert
 * aux fiches CPR se saisit ici, ou s'importe depuis un pack local.
 */
import { CYBERWARE_CATEGORIES, SKILLS, STATS, type Effect, type EntryOf } from "@polymorphe/cpr";
import {
  ARMOR_LOCATIONS,
  CYBERWARE_CATEGORY_NAMES,
  INSTALL_NAMES,
  SKILL_NAMES,
  STAT_NAMES,
} from "../cpr/labels.ts";
import { localize } from "../i18n.ts";
import type { WorkshopModule } from "../systems/types.ts";
import { Button, Select } from "../ui.tsx";
import { field, NumberField, Row, TextArea } from "./editors.tsx";
import { t } from "../translate.ts";

type WeaponData = EntryOf<"weapon">["data"];
type ArmorData = EntryOf<"armor">["data"];
type CyberwareData = EntryOf<"cyberware">["data"];
type GearData = EntryOf<"gear">["data"];

/** Des dés, avec un éventuel modificateur : `2d6`, `1d6+2`. */
const DICE = /^\d+d\d+([+-]\d+)?$/;

/** Compétences d'attaque proposées pour une arme. */
const WEAPON_SKILLS = [
  "handgun",
  "shoulder_arms",
  "heavy_weapons",
  "autofire",
  "archery",
  "melee_weapon",
  "martial_arts",
  "brawling",
] as const;

const QUALITIES = [
  { value: "poor", label: t("Médiocre") },
  { value: "standard", label: t("Standard") },
  { value: "excellent", label: t("Excellente") },
];

/** Champ texte court. */
function TextField({
  value,
  onChange,
  label,
  placeholder,
  className = "w-40",
}: {
  value: string | undefined;
  onChange(value: string): void;
  label: string;
  placeholder?: string;
  className?: string;
}) {
  return (
    <input
      aria-label={label}
      placeholder={placeholder}
      className={`${field} ${className}`}
      value={value ?? ""}
      onChange={(event) => onChange(event.target.value)}
    />
  );
}

/** Case à cocher libellée. */
function Check({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange(checked: boolean): void;
  label: string;
}) {
  return (
    <label className="flex items-center gap-2 text-sm">
      <input
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
      />
      {label}
    </label>
  );
}

/** Prix et description, communs à tous les types. */
function Common<Data extends { price: number; description?: { en: string; fr?: string } }>({
  data,
  set,
}: {
  data: Data;
  set(changes: Partial<Data>): void;
}) {
  return (
    <>
      <Row label={t("Prix (ED)")}>
        <NumberField
          label={t("Prix en eurodollars")}
          value={data.price}
          onChange={(price) => set({ price: price ?? 0 } as Partial<Data>)}
        />
      </Row>
      <div className="flex flex-col gap-1 text-sm">
        <span className="text-neutral-600">{t("Description")}</span>
        <TextArea
          label={t("Description")}
          value={data.description}
          onChange={(description) => set({ description } as Partial<Data>)}
        />
      </div>
    </>
  );
}

// ── Armes ──

function WeaponEditor({ data, onChange }: { data: WeaponData; onChange(data: WeaponData): void }) {
  const set = (changes: Partial<WeaponData>) => onChange({ ...data, ...changes });
  const ranged = data.magazine !== undefined;
  return (
    <div className="flex flex-col gap-3">
      <Row label={t("Famille")}>
        <TextField
          label={t("Famille d'arme")}
          placeholder={t("pistolet moyen, arme de mêlée lourde…")}
          className="w-64"
          value={data.weaponType}
          onChange={(weaponType) => set({ weaponType: weaponType || undefined })}
        />
      </Row>
      <Row label={t("Compétence")}>
        <Select
          aria-label={t("Compétence d'attaque")}
          value={data.skill}
          onChange={(skill) => set({ skill: skill as WeaponData["skill"] })}
          options={WEAPON_SKILLS.map((skill) => ({ value: skill, label: SKILL_NAMES[skill] }))}
        />
      </Row>
      <Row label={t("Dégâts")}>
        <TextField
          label={t("Dégâts")}
          placeholder="2d6"
          className="w-24"
          value={data.damage}
          onChange={(damage) => set({ damage: damage.replaceAll(/\s/g, "").toLowerCase() })}
        />
      </Row>
      <Row label={t("Cadence de tir (CdT)")}>
        <NumberField
          label={t("Cadence de tir")}
          min={1}
          value={data.rof}
          onChange={(rof) => set({ rof: Math.min(5, Math.max(1, rof ?? 1)) })}
        />
      </Row>
      <Row label={t("Mains")}>
        <Select
          aria-label={t("Nombre de mains")}
          value={String(data.hands)}
          onChange={(hands) => set({ hands: hands === "2" ? 2 : 1 })}
          options={[
            { value: "1", label: t("Une main") },
            { value: "2", label: t("Deux mains") },
          ]}
        />
        <Check
          label={t("Dissimulable")}
          checked={data.concealable}
          onChange={(concealable) => set({ concealable })}
        />
      </Row>
      <Check
        label={t("Arme à distance (chargeur et munitions)")}
        checked={ranged}
        onChange={(checked) =>
          set(checked ? { magazine: 10 } : { magazine: undefined, ammo: undefined })
        }
      />
      {ranged && (
        <>
          <Row label={t("Chargeur standard")}>
            <NumberField
              label={t("Chargeur standard")}
              min={1}
              value={data.magazine}
              onChange={(magazine) => set({ magazine: Math.max(1, magazine ?? 1) })}
            />
          </Row>
          <Row label={t("Munitions")}>
            <TextField
              label={t("Type de munitions")}
              placeholder={t("pistolet moyen, flèche…")}
              value={data.ammo}
              onChange={(ammo) => set({ ammo: ammo || undefined })}
            />
          </Row>
          <Row label={t("Tir automatique")}>
            <NumberField
              label={t("Multiplicateur du tir automatique")}
              min={1}
              value={data.autofire}
              onChange={(autofire) => set({ autofire })}
            />
            <span className="text-xs text-neutral-500">{t("vide : pas de tir automatique")}</span>
          </Row>
          <Check
            label={t("Tir de suppression")}
            checked={data.suppressive}
            onChange={(suppressive) => set({ suppressive })}
          />
        </>
      )}
      <Row label={t("Qualité")}>
        <Select
          aria-label={t("Qualité")}
          value={data.quality}
          onChange={(quality) => set({ quality: quality as WeaponData["quality"] })}
          options={QUALITIES}
        />
      </Row>
      <Row label={t("Bonus d'attaque")}>
        <NumberField
          label={t("Bonus au jet d'attaque")}
          min={-10}
          value={data.attackBonus}
          onChange={(attackBonus) => set({ attackBonus: attackBonus ?? 0 })}
        />
      </Row>
      <Row label={t("Particularités")}>
        <TextField
          label={t("Particularités, séparées par des virgules")}
          placeholder={t("explosion, chevrotine")}
          className="w-64"
          value={data.traits.join(", ")}
          onChange={(text) =>
            set({
              traits: text
                .split(",")
                .map((trait) => trait.trim())
                .filter(Boolean),
            })
          }
        />
      </Row>
      <Common data={data} set={set} />
    </div>
  );
}

// ── Armures ──

function ArmorEditor({ data, onChange }: { data: ArmorData; onChange(data: ArmorData): void }) {
  const set = (changes: Partial<ArmorData>) => onChange({ ...data, ...changes });
  return (
    <div className="flex flex-col gap-3">
      <Row label={t("Emplacement")}>
        <Select
          aria-label={t("Emplacement")}
          value={data.location}
          onChange={(location) => set({ location: location as ArmorData["location"] })}
          options={Object.entries(ARMOR_LOCATIONS).map(([value, label]) => ({ value, label }))}
        />
      </Row>
      <Row label={data.location === "shield" ? t("Points de santé") : t("Pouvoir d'arrêt (PA)")}>
        <NumberField label={t("PA")} value={data.sp} onChange={(sp) => set({ sp: sp ?? 0 })} />
      </Row>
      <Row label={t("Malus (RÉF, DEX, MOUV)")}>
        <NumberField
          label={t("Malus d'armure")}
          value={data.penalty}
          onChange={(penalty) => set({ penalty: penalty ?? 0 })}
        />
      </Row>
      <Common data={data} set={set} />
    </div>
  );
}

// ── Cyberimplants ──

/** Cibles proposées pour un bonus d'implant. */
const BONUS_TARGETS = [
  { value: "initiative", label: t("Initiative") },
  { value: "hp", label: t("PS maximum") },
  { value: "humanity", label: t("Humanité maximum") },
  { value: "armor:head", label: t("PA de la tête") },
  { value: "armor:body", label: t("PA du corps") },
  // L'EMP dépend de l'Humanité : un bonus direct n'aurait pas de sens.
  ...STATS.filter((stat) => stat !== "emp").map((stat) => ({
    value: `stat:${stat}`,
    label: STAT_NAMES[stat].long,
  })),
  ...SKILLS.map((skill) => ({ value: `skill:${skill}`, label: SKILL_NAMES[skill] })).sort((a, b) =>
    a.label.localeCompare(b.label, "fr"),
  ),
];
const SKILL_TARGETS = BONUS_TARGETS.filter((option) => option.value.startsWith("skill:"));

/**
 * Effets d'un implant, en deux formes simples :
 * - un bonus chiffré (+2 en Perception, +1 à l'initiative) ;
 * - une puce de compétence, qui donne un niveau minimum à une compétence.
 */
function CyberEffectsEditor({
  effects,
  onChange,
}: {
  effects: Effect[];
  onChange(effects: Effect[]): void;
}) {
  const update = (index: number, effect: Effect) =>
    onChange(effects.map((current, at) => (at === index ? effect : current)));
  return (
    <div className="flex flex-col gap-2 text-sm">
      {effects.map((effect, index) => {
        if (effect.type !== "bonus" && effect.type !== "base") {
          // Effet d'une autre forme (pack importé) : affiché, pas modifiable ici.
          return (
            <p key={index} className="text-xs text-neutral-500">
              {t("Effet")} {effect.type} {t("non modifiable ici.")}
            </p>
          );
        }
        const chip = effect.type === "base";
        return (
          <div key={index} className="flex items-center gap-2">
            <Select
              aria-label={t("Forme de l'effet")}
              value={effect.type}
              onChange={(type) =>
                update(index, {
                  type: type as "bonus" | "base",
                  target: type === "base" ? "skill:perception" : effect.target,
                  value: effect.value,
                })
              }
              options={[
                { value: "bonus", label: t("Bonus") },
                { value: "base", label: t("Puce de compétence") },
              ]}
            />
            <Select
              aria-label={t("Cible de l'effet")}
              className="w-48"
              value={effect.target}
              onChange={(target) => update(index, { ...effect, target })}
              options={chip ? SKILL_TARGETS : BONUS_TARGETS}
            />
            <span className="text-neutral-500">{chip ? t("niveau") : "+"}</span>
            <input
              type="number"
              aria-label={chip ? t("Niveau donné par la puce") : t("Valeur du bonus")}
              className={`${field} w-16 text-right`}
              value={Number(effect.value) || 0}
              onChange={(event) => update(index, { ...effect, value: event.target.value || "0" })}
            />
            <Button
              variant="ghost"
              aria-label={t("Retirer cet effet")}
              onClick={() => onChange(effects.filter((_, at) => at !== index))}
            >
              {t("Retirer")}
            </Button>
          </div>
        );
      })}
      <div className="flex gap-2">
        <Button
          onClick={() =>
            onChange([...effects, { type: "bonus", target: "skill:perception", value: "1" }])
          }
        >
          {t("Ajouter un bonus")}
        </Button>
        <Button
          onClick={() =>
            onChange([...effects, { type: "base", target: "skill:perception", value: "3" }])
          }
        >
          {t("Ajouter une puce de compétence")}
        </Button>
      </div>
    </div>
  );
}

function CyberwareEditor({
  data,
  onChange,
}: {
  data: CyberwareData;
  onChange(data: CyberwareData): void;
}) {
  const set = (changes: Partial<CyberwareData>) => onChange({ ...data, ...changes });
  return (
    <div className="flex flex-col gap-3">
      <Row label={t("Catégorie")}>
        <Select
          aria-label={t("Catégorie")}
          value={data.category}
          onChange={(category) => set({ category: category as CyberwareData["category"] })}
          options={CYBERWARE_CATEGORIES.map((category) => ({
            value: category,
            label: CYBERWARE_CATEGORY_NAMES[category],
          }))}
        />
      </Row>
      <Row label={t("Installation")}>
        <Select
          aria-label={t("Lieu d'installation")}
          value={data.install}
          onChange={(install) => set({ install: install as CyberwareData["install"] })}
          options={Object.entries(INSTALL_NAMES).map(([value, label]) => ({ value, label }))}
        />
      </Row>
      <Row label={t("Perte d'Humanité")}>
        <NumberField
          label={t("Perte d'Humanité fixe (création)")}
          value={data.humanityLoss.fixed}
          onChange={(fixed) => set({ humanityLoss: { ...data.humanityLoss, fixed: fixed ?? 0 } })}
        />
        <TextField
          label={t("Perte d'Humanité en dés")}
          placeholder="2d6"
          className="w-24"
          value={data.humanityLoss.dice}
          onChange={(text) => {
            const dice = text.replaceAll(/\s/g, "").toLowerCase();
            set({ humanityLoss: { fixed: data.humanityLoss.fixed, ...(dice && { dice }) } });
          }}
        />
        <span className="text-xs text-neutral-500">{t("valeur fixe, puis les dés")}</span>
      </Row>
      <Check
        label={t("Implant de base : il accueille des options (câblage neural, cyberœil…)")}
        checked={data.foundation}
        onChange={(foundation) =>
          set({
            foundation,
            slots: foundation ? Math.max(data.slots, 1) : 0,
            requiresFoundation: false,
          })
        }
      />
      {data.foundation && (
        <Row label={t("Emplacements d'options")}>
          <NumberField
            label={t("Emplacements d'options")}
            value={data.slots}
            onChange={(slots) => set({ slots: slots ?? 0 })}
          />
        </Row>
      )}
      {!data.foundation && (
        <Check
          label={t("Option : se pose dans un implant de base de la même catégorie")}
          checked={data.requiresFoundation}
          onChange={(requiresFoundation) => set({ requiresFoundation })}
        />
      )}
      {data.requiresFoundation && (
        <Row label={t("Emplacements occupés")}>
          <NumberField
            label={t("Emplacements occupés")}
            min={1}
            value={data.slotCost}
            onChange={(slotCost) => set({ slotCost: Math.max(1, slotCost ?? 1) })}
          />
        </Row>
      )}
      <Check
        label={t("Se pose par paire (deux yeux, deux oreilles…)")}
        checked={data.paired}
        onChange={(paired) => set({ paired })}
      />
      <div className="flex flex-col gap-1 text-sm">
        <span className="text-neutral-600">{t("Effets sur la fiche")}</span>
        <CyberEffectsEditor effects={data.effects} onChange={(effects) => set({ effects })} />
      </div>
      <Common data={data} set={set} />
    </div>
  );
}

// ── Équipement ──

function GearEditor({ data, onChange }: { data: GearData; onChange(data: GearData): void }) {
  const set = (changes: Partial<GearData>) => onChange({ ...data, ...changes });
  return (
    <div className="flex flex-col gap-3">
      <Common data={data} set={set} />
    </div>
  );
}

// ── Affichage ──

/** Libellé d'une cible d'effet. */
function targetLabel(target: string): string {
  return BONUS_TARGETS.find((option) => option.value === target)?.label ?? target;
}

/** Ce que l'affichage lit d'une entrée : du workshop ou du contenu d'une fiche. */
type Displayed = { type: string; data: unknown };

/** Résumé lisible d'une entrée, ligne par ligne. */
function summary(entry: Displayed): string[] {
  if (entry.type === "weapon") {
    const data = entry.data as WeaponData;
    return [
      [data.weaponType, SKILL_NAMES[data.skill]].filter(Boolean).join(" · "),
      t("Dégâts {0} · CdT {1} · {2}{3}", [
        data.damage,
        data.rof,
        data.hands === 2 ? t("deux mains") : t("une main"),
        data.concealable ? t(" · dissimulable") : "",
      ]),
      ...(data.magazine !== undefined
        ? [
            t("Chargeur {0}{1}{2}{3}", [
              data.magazine,
              data.ammo ? ` (${data.ammo})` : "",
              data.autofire ? t(" · tir automatique ({0})", [data.autofire]) : "",
              data.suppressive ? t(" · tir de suppression") : "",
            ]),
          ]
        : []),
      ...(data.quality !== "standard"
        ? [t("Qualité {0}", [QUALITIES.find((q) => q.value === data.quality)?.label.toLowerCase()])]
        : []),
      ...(data.attackBonus
        ? [t("Bonus d'attaque {0}{1}", [data.attackBonus > 0 ? "+" : "", data.attackBonus])]
        : []),
      ...(data.traits.length > 0 ? [t("Particularités : {0}", [data.traits.join(", ")])] : []),
      t("{0} ED", [data.price]),
    ];
  }
  if (entry.type === "armor") {
    const data = entry.data as ArmorData;
    return [
      `${ARMOR_LOCATIONS[data.location]} · ${data.location === "shield" ? "PS" : "PA"} ${data.sp}${data.penalty ? t(" · malus −{0} à RÉF, DEX et MOUV", [data.penalty]) : ""}`,
      t("{0} ED", [data.price]),
    ];
  }
  if (entry.type === "cyberware") {
    const data = entry.data as CyberwareData;
    const loss = data.humanityLoss.dice
      ? `${data.humanityLoss.fixed} (${data.humanityLoss.dice})`
      : String(data.humanityLoss.fixed);
    return [
      t("{0} · {1} · perte d'Humanité {2}", [
        CYBERWARE_CATEGORY_NAMES[data.category],
        INSTALL_NAMES[data.install],
        loss,
      ]),
      ...(data.foundation ? [t("Implant de base, {0} emplacements d'options", [data.slots])] : []),
      ...(data.requiresFoundation
        ? [t("Option : {0} emplacement{1}", [data.slotCost, data.slotCost > 1 ? "s" : ""])]
        : []),
      ...(data.paired ? [t("Se pose par paire")] : []),
      ...data.effects.flatMap((effect) =>
        effect.type === "bonus"
          ? [
              t("Bonus {0}{1} : {2}", [
                Number(effect.value) >= 0 ? "+" : "",
                effect.value,
                targetLabel(effect.target),
              ]),
            ]
          : effect.type === "base"
            ? [t("Puce : {0} au niveau {1}", [targetLabel(effect.target), effect.value])]
            : [],
      ),
      t("{0} ED", [data.price]),
    ];
  }
  const data = entry.data as GearData;
  return [t("{0} ED", [data.price])];
}

/** Résumé et description d'une entrée ; sert aussi à l'inventaire de la fiche. */
export function CprEntryDetails({ entry }: { entry: Displayed }) {
  const description = (entry.data as { description?: { en: string; fr?: string } }).description;
  return (
    <>
      <ul className="text-sm">
        {summary(entry).map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
      {description && (
        <p className="mt-3 text-sm whitespace-pre-line text-neutral-700">{localize(description)}</p>
      )}
    </>
  );
}

// ── Module ──

/** Formulaire de saisie, selon le type de l'entrée. */
function Editor({
  type,
  data,
  onChange,
}: {
  type: string;
  data: unknown;
  onChange(data: unknown): void;
}) {
  if (type === "weapon") return <WeaponEditor data={data as WeaponData} onChange={onChange} />;
  if (type === "armor") return <ArmorEditor data={data as ArmorData} onChange={onChange} />;
  if (type === "cyberware") {
    return <CyberwareEditor data={data as CyberwareData} onChange={onChange} />;
  }
  return <GearEditor data={data as GearData} onChange={onChange} />;
}

export const cprWorkshop: WorkshopModule = {
  types: [
    {
      type: "weapon",
      plural: t("Armes"),
      createLabel: t("Créer une arme"),
      newTitle: t("Nouvelle arme"),
    },
    {
      type: "armor",
      plural: t("Armures"),
      createLabel: t("Créer une armure"),
      newTitle: t("Nouvelle armure"),
    },
    {
      type: "cyberware",
      plural: t("Cyberimplants"),
      createLabel: t("Créer un cyberimplant"),
      newTitle: t("Nouveau cyberimplant"),
    },
    {
      type: "gear",
      plural: t("Équipement"),
      createLabel: t("Créer de l'équipement"),
      newTitle: t("Nouvel équipement"),
    },
  ],
  typeNames: {
    weapon: t("Arme"),
    armor: t("Armure"),
    cyberware: t("Cyberimplant"),
    gear: t("Équipement"),
  },
  officialLabel: t("Contenu officiel"),

  blank(type): WeaponData | ArmorData | CyberwareData | GearData {
    if (type === "weapon") {
      return {
        skill: "handgun",
        damage: "2d6",
        rof: 2,
        hands: 1,
        concealable: false,
        magazine: 10,
        suppressive: false,
        quality: "standard",
        attackBonus: 0,
        traits: [],
        price: 0,
      };
    }
    if (type === "armor") return { location: "body", sp: 0, penalty: 0, price: 0 };
    if (type === "cyberware") {
      return {
        category: "fashionware",
        install: "mall",
        humanityLoss: { fixed: 0 },
        foundation: false,
        slots: 0,
        requiresFoundation: false,
        slotCost: 1,
        paired: false,
        effects: [],
        price: 0,
      };
    }
    return { price: 0 };
  },

  // Les éditeurs CPR n'ont besoin d'aucune liste du contenu.
  async loadOptions() {
    return null;
  },

  Editor,

  problems(type, data) {
    if (type === "weapon") {
      return DICE.test((data as WeaponData).damage)
        ? []
        : [t("Les dégâts s'écrivent en dés, par exemple 2d6 ou 1d6+2.")];
    }
    if (type === "cyberware") {
      const dice = (data as CyberwareData).humanityLoss.dice;
      return dice && !DICE.test(dice)
        ? [t("La perte d'Humanité en dés s'écrit par exemple 2d6 ou 1d6+2.")]
        : [];
    }
    return [];
  },

  Details: CprEntryDetails,
};
