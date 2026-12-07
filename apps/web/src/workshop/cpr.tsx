/**
 * Le workshop de Cyberpunk RED : armes, armures, cyberimplants, équipement,
 * et les modèles de PNJ du MJ.
 *
 * Aucun contenu du livre n'est livré avec l'application : tout ce qui sert
 * aux fiches CPR se saisit ici, ou s'importe depuis un pack local.
 */
import {
  CYBERWARE_CATEGORIES,
  SKILLS,
  STATS,
  type CprContentEntry,
  type Effect,
  type EntryOf,
  type Skill,
} from "@polymorphe/cpr";
import {
  ARMOR_LOCATIONS,
  CYBERWARE_CATEGORY_NAMES,
  INSTALL_NAMES,
  SKILL_NAMES,
  STAT_NAMES,
} from "../cpr/labels.ts";
import { loadContent } from "../content.ts";
import { localize } from "../i18n.ts";
import { EntryPicker } from "../sheet/EntryPicker.tsx";
import type { WorkshopModule } from "../systems/types.ts";
import { Button, Select } from "../ui.tsx";
import { field, NumberField, Row, TextArea } from "./editors.tsx";
import { t } from "../translate.ts";

type WeaponData = EntryOf<"weapon">["data"];
type ArmorData = EntryOf<"armor">["data"];
type CyberwareData = EntryOf<"cyberware">["data"];
type GearData = EntryOf<"gear">["data"];
type NpcData = EntryOf<"npc">["data"];
/** Ce que les éditeurs chargent : le contenu du workshop que les PNJ reprennent. */
type Options = {
  weapons: EntryOf<"weapon">[];
  armors: EntryOf<"armor">[];
  cyberware: EntryOf<"cyberware">[];
  gear: EntryOf<"gear">[];
};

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
        <span className="text-ink-soft">{t("Description")}</span>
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
            <span className="text-xs text-muted">{t("vide : pas de tir automatique")}</span>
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
            <p key={index} className="text-xs text-muted">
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
            <span className="text-muted">{chip ? t("niveau") : "+"}</span>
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
        <span className="text-xs text-muted">{t("valeur fixe, puis les dés")}</span>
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
        <span className="text-ink-soft">{t("Effets sur la fiche")}</span>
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

// ── PNJ ──

/** Une liste de textes, un par ligne. */
function LinesField({
  value,
  onChange,
  label,
}: {
  value: string[];
  onChange(value: string[]): void;
  label: string;
}) {
  return (
    <textarea
      aria-label={label}
      rows={Math.max(2, value.length + 1)}
      className={`${field} w-full`}
      value={value.join("\n")}
      onChange={(event) => onChange(event.target.value.split("\n"))}
    />
  );
}

/** Retire les lignes vides d'une liste saisie ligne par ligne. */
const cleanLines = (lines: string[]) => lines.map((line) => line.trim()).filter(Boolean);

/** Compétences par ordre alphabétique de leur nom affiché. */
const SORTED_SKILLS = [...SKILLS].sort((a, b) => SKILL_NAMES[a].localeCompare(SKILL_NAMES[b]));

function NpcEditor({
  data,
  onChange,
  options,
}: {
  data: NpcData;
  onChange(data: NpcData): void;
  options: Options;
}) {
  const set = (changes: Partial<NpcData>) => onChange({ ...data, ...changes });
  // Les entrées reprises du workshop sont copiées : le PNJ ne dépend de rien.
  const addLine = (lines: string[], line: string) => [...lines.filter((l) => l.trim()), line];
  const skills = Object.entries(data.skills) as [Skill, number][];
  const missing = SORTED_SKILLS.filter((skill) => data.skills[skill] === undefined);
  const setWeapon = (index: number, changes: Partial<NpcData["weapons"][number]>) =>
    set({
      weapons: data.weapons.map((weapon, i) => (i === index ? { ...weapon, ...changes } : weapon)),
    });
  return (
    <div className="flex flex-col gap-3">
      <Row label={t("Rôle")}>
        <TextField
          label={t("Rôle")}
          placeholder={t("Solo, boosterganger…")}
          className="w-64"
          value={data.role}
          onChange={(role) => set({ role: role || undefined })}
        />
      </Row>
      <fieldset className="text-sm">
        <legend className="mb-1 text-ink-soft">{t("Caractéristiques")}</legend>
        <div className="grid grid-cols-5 gap-2">
          {STATS.map((stat) => (
            <label key={stat} className="flex flex-col items-center gap-1">
              <span className="text-xs font-medium" title={STAT_NAMES[stat].long}>
                {STAT_NAMES[stat].short}
              </span>
              <NumberField
                label={STAT_NAMES[stat].long}
                className="w-16"
                max={20}
                value={data.stats[stat]}
                onChange={(value) => set({ stats: { ...data.stats, [stat]: value ?? 0 } })}
              />
            </label>
          ))}
        </div>
      </fieldset>
      <Row label={t("Points de santé")}>
        <NumberField
          label={t("Points de santé")}
          min={1}
          value={data.hitPoints}
          onChange={(hitPoints) => set({ hitPoints: Math.max(1, hitPoints ?? 1) })}
        />
      </Row>
      <Row label={t("Armure (PA)")}>
        <label className="flex items-center gap-2 text-sm">
          {t("Tête")}
          <NumberField
            label={t("PA de la tête")}
            className="w-16"
            max={50}
            value={data.armor.head}
            onChange={(head) => set({ armor: { ...data.armor, head: head ?? 0 } })}
          />
        </label>
        <label className="flex items-center gap-2 text-sm">
          {t("Corps")}
          <NumberField
            label={t("PA du corps")}
            className="w-16"
            max={50}
            value={data.armor.body}
            onChange={(body) => set({ armor: { ...data.armor, body: body ?? 0 } })}
          />
        </label>
      </Row>
      <div className="flex flex-col gap-2 text-sm">
        <span className="text-ink-soft">{t("Compétences (base : CARAC + niveau)")}</span>
        {skills.map(([skill, value]) => (
          <div key={skill} className="flex items-center gap-2">
            <span className="min-w-0 flex-1">{SKILL_NAMES[skill]}</span>
            <NumberField
              label={t("Base de {0}", [SKILL_NAMES[skill]])}
              className="w-16"
              max={40}
              value={value}
              onChange={(base) => set({ skills: { ...data.skills, [skill]: base ?? 0 } })}
            />
            <Button
              variant="ghost"
              onClick={() => {
                const next = { ...data.skills };
                delete next[skill];
                set({ skills: next });
              }}
            >
              {t("Retirer")}
            </Button>
          </div>
        ))}
        {missing.length > 0 && (
          <div>
            <Select
              aria-label={t("Ajouter une compétence")}
              value=""
              onChange={(skill) => {
                if (skill) set({ skills: { ...data.skills, [skill]: 10 } });
              }}
              options={[
                { value: "", label: t("Ajouter une compétence…") },
                ...missing.map((skill) => ({ value: skill, label: SKILL_NAMES[skill] })),
              ]}
            />
          </div>
        )}
      </div>
      <div className="flex flex-col gap-2 text-sm">
        <span className="text-ink-soft">{t("Armes")}</span>
        {data.weapons.map((weapon, index) => (
          <div key={index} className="flex flex-wrap items-center gap-2">
            <TextField
              label={t("Nom de l'arme {0}", [index + 1])}
              placeholder={t("Nom de l'arme")}
              className="min-w-0 flex-1"
              value={weapon.name}
              onChange={(name) => setWeapon(index, { name })}
            />
            <TextField
              label={t("Dégâts de l'arme {0}", [index + 1])}
              placeholder="2d6"
              className="w-20"
              value={weapon.damage}
              onChange={(damage) =>
                setWeapon(index, { damage: damage.replaceAll(/\s/g, "").toLowerCase() })
              }
            />
            <NumberField
              label={t("Cadence de tir de l'arme {0}", [index + 1])}
              className="w-14"
              min={1}
              max={5}
              value={weapon.rof}
              onChange={(rof) => setWeapon(index, { rof: Math.min(5, Math.max(1, rof ?? 1)) })}
            />
            <TextField
              label={t("Particularités de l'arme {0}", [index + 1])}
              placeholder={t("Particularités")}
              className="w-48"
              value={weapon.notes}
              onChange={(notes) => setWeapon(index, { notes: notes || undefined })}
            />
            <Button
              variant="ghost"
              onClick={() => set({ weapons: data.weapons.filter((_, i) => i !== index) })}
            >
              {t("Retirer")}
            </Button>
          </div>
        ))}
        <div>
          <Button
            onClick={() => set({ weapons: [...data.weapons, { name: "", damage: "2d6", rof: 1 }] })}
          >
            {t("Créer une arme pour ce PNJ")}
          </Button>
        </div>
        <EntryPicker
          entries={options.weapons}
          placeholder={t("Chercher une arme du workshop")}
          action={t("Reprendre")}
          detail={(entry) => t("Dégâts {0} · CdT {1}", [entry.data.damage, entry.data.rof])}
          onPick={(entry) =>
            set({
              weapons: [
                ...data.weapons,
                {
                  name: localize(entry.name),
                  damage: entry.data.damage,
                  rof: entry.data.rof,
                  ...(entry.data.traits.length > 0 && { notes: entry.data.traits.join(", ") }),
                },
              ],
            })
          }
        />
      </div>
      <div className="flex flex-col gap-1 text-sm">
        <span className="text-ink-soft">{t("Reprendre une armure du workshop")}</span>
        <EntryPicker
          entries={options.armors}
          placeholder={t("Chercher une armure du workshop")}
          action={t("Reprendre")}
          detail={(entry) => `${ARMOR_LOCATIONS[entry.data.location]} · ${entry.data.sp}`}
          onPick={(entry) => {
            // L'armure donne son PA à l'emplacement protégé ; un bouclier va dans l'équipement.
            const { location, sp } = entry.data;
            set({
              ...(location !== "shield" && { armor: { ...data.armor, [location]: sp } }),
              gear: addLine(data.gear, localize(entry.name)),
            });
          }}
        />
      </div>
      <div className="flex flex-col gap-1 text-sm">
        <span className="text-ink-soft">{t("Cyberimplants (un par ligne)")}</span>
        <LinesField
          label={t("Cyberimplants")}
          value={data.cyberware}
          onChange={(cyberware) => set({ cyberware })}
        />
        <EntryPicker
          entries={options.cyberware}
          placeholder={t("Chercher un cyberimplant du workshop")}
          action={t("Reprendre")}
          detail={(entry) => CYBERWARE_CATEGORY_NAMES[entry.data.category]}
          onPick={(entry) => set({ cyberware: addLine(data.cyberware, localize(entry.name)) })}
        />
      </div>
      <div className="flex flex-col gap-1 text-sm">
        <span className="text-ink-soft">{t("Équipement (un par ligne)")}</span>
        <LinesField label={t("Équipement")} value={data.gear} onChange={(gear) => set({ gear })} />
        <EntryPicker
          entries={options.gear}
          placeholder={t("Chercher de l'équipement du workshop")}
          action={t("Reprendre")}
          onPick={(entry) => set({ gear: addLine(data.gear, localize(entry.name)) })}
        />
      </div>
      <div className="flex flex-col gap-1 text-sm">
        <span className="text-ink-soft">{t("Notes")}</span>
        <TextArea
          label={t("Notes sur le PNJ")}
          value={data.description}
          onChange={(description) => set({ description })}
        />
      </div>
    </div>
  );
}

/** Le bloc de statistiques d'un PNJ, tel que le MJ le lit en partie. */
export function CprNpcBlock({ data }: { data: NpcData }) {
  const skills = Object.entries(data.skills) as [Skill, number][];
  return (
    <div className="flex flex-col gap-2 text-sm">
      {data.role && <p className="text-ink-soft">{data.role}</p>}
      <dl className="grid grid-cols-5 gap-1 text-center">
        {STATS.map((stat) => (
          <div key={stat} className="rounded-card bg-surface-2 py-1">
            <dt className="text-xs text-muted" title={STAT_NAMES[stat].long}>
              {STAT_NAMES[stat].short}
            </dt>
            <dd className="font-semibold">{data.stats[stat]}</dd>
          </div>
        ))}
      </dl>
      <p>
        {t("PS {0} · grièvement blessé à {1} · PA tête {2}, corps {3}", [
          data.hitPoints,
          Math.ceil(data.hitPoints / 2),
          data.armor.head,
          data.armor.body,
        ])}
      </p>
      {skills.length > 0 && (
        <p>
          <span className="font-medium">{t("Compétences :")}</span>{" "}
          {skills.map(([skill, base]) => `${SKILL_NAMES[skill]} ${base}`).join(", ")}
        </p>
      )}
      {data.weapons.length > 0 && (
        <ul>
          {data.weapons.map((weapon, index) => (
            <li key={index}>
              <span className="font-medium">{weapon.name}</span>{" "}
              {t("{0} · CdT {1}", [weapon.damage, weapon.rof])}
              {weapon.notes && ` · ${weapon.notes}`}
            </li>
          ))}
        </ul>
      )}
      {data.cyberware.length > 0 && (
        <p>
          <span className="font-medium">{t("Cyberimplants :")}</span> {data.cyberware.join(", ")}
        </p>
      )}
      {data.gear.length > 0 && (
        <p>
          <span className="font-medium">{t("Équipement :")}</span> {data.gear.join(", ")}
        </p>
      )}
      {data.description && (
        <p className="whitespace-pre-line text-ink-soft">{localize(data.description)}</p>
      )}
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
  if (entry.type === "npc") return <CprNpcBlock data={entry.data as NpcData} />;
  const description = (entry.data as { description?: { en: string; fr?: string } }).description;
  return (
    <>
      <ul className="text-sm">
        {summary(entry).map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
      {description && (
        <p className="mt-3 text-sm whitespace-pre-line text-ink-soft">{localize(description)}</p>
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
  options,
}: {
  type: string;
  data: unknown;
  onChange(data: unknown): void;
  options: unknown;
}) {
  if (type === "weapon") return <WeaponEditor data={data as WeaponData} onChange={onChange} />;
  if (type === "armor") return <ArmorEditor data={data as ArmorData} onChange={onChange} />;
  if (type === "cyberware") {
    return <CyberwareEditor data={data as CyberwareData} onChange={onChange} />;
  }
  if (type === "npc") {
    return <NpcEditor data={data as NpcData} onChange={onChange} options={options as Options} />;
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
    {
      type: "npc",
      plural: t("PNJ"),
      createLabel: t("Créer un PNJ"),
      newTitle: t("Nouveau PNJ"),
    },
  ],
  typeNames: {
    weapon: t("Arme"),
    armor: t("Armure"),
    cyberware: t("Cyberimplant"),
    gear: t("Équipement"),
    npc: t("PNJ"),
  },
  imageTypes: ["npc"],
  officialLabel: t("Contenu officiel"),

  blank(type): WeaponData | ArmorData | CyberwareData | GearData | NpcData {
    if (type === "npc") {
      // Un homme de main ordinaire : 5 partout, 35 PS (10 + 5 × moyenne de COR et VOL).
      return {
        stats: Object.fromEntries(STATS.map((stat) => [stat, 5])) as NpcData["stats"],
        hitPoints: 35,
        skills: {},
        armor: { head: 0, body: 0 },
        weapons: [],
        cyberware: [],
        gear: [],
      };
    }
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

  // Les PNJ reprennent armes, armures, cyberimplants et équipement du workshop.
  async loadOptions(): Promise<Options> {
    const entries = await loadContent<CprContentEntry>("cpr");
    const of = <Type extends CprContentEntry["type"]>(type: Type) =>
      entries.filter((entry): entry is EntryOf<Type> => entry.type === type);
    return {
      weapons: of("weapon"),
      armors: of("armor"),
      cyberware: of("cyberware"),
      gear: of("gear"),
    };
  },

  Editor,

  // Les listes saisies ligne par ligne perdent leurs lignes vides à l'enregistrement.
  normalize(type, data) {
    if (type !== "npc") return data;
    const npc = data as NpcData;
    return {
      ...npc,
      cyberware: cleanLines(npc.cyberware),
      gear: cleanLines(npc.gear),
      weapons: npc.weapons.map((weapon) => ({ ...weapon, name: weapon.name.trim() })),
    };
  },

  problems(type, data) {
    if (type === "npc") {
      const { weapons } = data as NpcData;
      return [
        ...(weapons.some((weapon) => !weapon.name.trim())
          ? [t("Chaque arme doit avoir un nom.")]
          : []),
        ...(weapons.some((weapon) => !DICE.test(weapon.damage))
          ? [t("Les dégâts s'écrivent en dés, par exemple 2d6 ou 1d6+2.")]
          : []),
      ];
    }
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
