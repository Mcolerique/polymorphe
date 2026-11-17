/**
 * Formulaires du workshop : un éditeur par type de contenu.
 *
 * Chaque éditeur reçoit les données de l'entrée (`data`) et signale chaque
 * modification. Les unités suivent les livres français : poids en
 * kilogrammes, distances en mètres ; le contenu reste en livres et en pieds.
 */
import type { LocalizedText } from "@polymorphe/core";
import type { EntryOf } from "@polymorphe/dnd5e";
import { CATEGORY_NAMES, DAMAGE_TYPES, localize, WEAPON_PROPERTIES } from "../i18n.ts";
import { Select } from "../ui.tsx";
import { EffectsEditor } from "./EffectsEditor.tsx";

export type ItemData = EntryOf<"item">["data"];
export type SpellData = EntryOf<"spell">["data"];

/** Une livre vaut un demi-kilo ; un pied, 30 cm (1,5 m pour 5 pieds). */
const KG_PER_POUND = 0.5;
const METERS_PER_FOOT = 0.3;

const round = (value: number) => Math.round(value * 100) / 100;

/** Texte saisi en français, rangé dans les deux langues (l'anglais sert de repli). */
export function frenchText(text: string): LocalizedText {
  return { en: text, fr: text };
}

export const field = "rounded-md border border-neutral-300 px-2 py-1 text-sm";

/** Un champ libellé, sur une ligne de formulaire. */
export function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="flex flex-wrap items-center gap-2 text-sm">
      <span className="w-40 shrink-0 text-neutral-600">{label}</span>
      {children}
    </label>
  );
}

/** Champ numérique contrôlé, dans l'unité affichée. */
export function NumberField({
  value,
  onChange,
  step = 1,
  min = 0,
  label,
  className = "w-24",
}: {
  value: number | undefined;
  onChange(value: number | undefined): void;
  step?: number;
  min?: number;
  label: string;
  className?: string;
}) {
  return (
    <input
      type="number"
      aria-label={label}
      step={step}
      min={min}
      className={`${field} ${className} text-right`}
      value={value ?? ""}
      onChange={(event) => {
        const raw = event.target.value;
        onChange(raw === "" ? undefined : Number(raw));
      }}
    />
  );
}

/** Zone de texte localisée. */
export function TextArea({
  value,
  onChange,
  label,
  rows = 4,
}: {
  value: LocalizedText | undefined;
  onChange(value: LocalizedText | undefined): void;
  label: string;
  rows?: number;
}) {
  return (
    <textarea
      aria-label={label}
      rows={rows}
      className={`${field} w-full`}
      value={localize(value)}
      onChange={(event) =>
        onChange(event.target.value ? frenchText(event.target.value) : undefined)
      }
    />
  );
}

const KINDS = [
  { value: "gear", label: "Objet divers" },
  { value: "weapon", label: "Arme" },
  { value: "armor", label: "Armure" },
  { value: "shield", label: "Bouclier" },
];

const RARITIES = [
  { value: "common", label: "Courant" },
  { value: "uncommon", label: "Peu courant" },
  { value: "rare", label: "Rare" },
  { value: "very-rare", label: "Très rare" },
  { value: "legendary", label: "Légendaire" },
  { value: "artifact", label: "Artefact" },
];

/** Données d'un objet neuf. */
export function blankItem(): ItemData {
  return { kind: "gear", weight: 0, requiresAttunement: false, effects: [] };
}

/**
 * Change le genre d'objet en gardant ce qui est commun (poids, description,
 * effets…) et en complétant ce que le nouveau genre exige.
 */
function switchKind(data: ItemData, kind: string): ItemData {
  const common = {
    weight: data.weight,
    requiresAttunement: data.requiresAttunement,
    effects: data.effects,
    ...(data.description ? { description: data.description } : {}),
    ...(data.cost ? { cost: data.cost } : {}),
    ...(data.rarity ? { rarity: data.rarity } : {}),
    ...(data.container ? { container: data.container } : {}),
  };
  switch (kind) {
    case "weapon":
      return {
        ...common,
        kind: "weapon",
        category: "simple",
        ranged: false,
        damage: { dice: "1d6", type: "slashing" },
        properties: [],
        magicBonus: 0,
      };
    case "armor":
      return { ...common, kind: "armor", category: "light", ac: 11, stealthDisadvantage: false };
    case "shield":
      return { ...common, kind: "shield", ac: 2 };
    default:
      return { ...common, kind: "gear" };
  }
}

export function ItemEditor({ data, onChange }: { data: ItemData; onChange(data: ItemData): void }) {
  const set = (changes: Partial<ItemData>) => onChange({ ...data, ...changes } as ItemData);

  return (
    <div className="flex flex-col gap-3">
      <Row label="Genre">
        <Select
          aria-label="Genre d'objet"
          value={data.kind}
          onChange={(kind) => onChange(switchKind(data, kind))}
          options={KINDS}
        />
      </Row>
      <Row label="Poids (kg)">
        <NumberField
          label="Poids en kilogrammes"
          step={0.1}
          value={round(data.weight * KG_PER_POUND)}
          onChange={(kg) => set({ weight: (kg ?? 0) / KG_PER_POUND })}
        />
      </Row>
      <Row label="Prix">
        <NumberField
          label="Prix"
          value={data.cost?.quantity}
          onChange={(quantity) =>
            set({
              cost:
                quantity === undefined ? undefined : { quantity, unit: data.cost?.unit ?? "gp" },
            })
          }
        />
        <Select
          aria-label="Monnaie"
          value={data.cost?.unit ?? "gp"}
          onChange={(unit) => set({ cost: { quantity: data.cost?.quantity ?? 0, unit } })}
          options={[
            { value: "pp", label: "pp" },
            { value: "gp", label: "po" },
            { value: "ep", label: "pe" },
            { value: "sp", label: "pa" },
            { value: "cp", label: "pc" },
          ]}
        />
      </Row>
      <Row label="Rareté">
        <Select
          aria-label="Rareté"
          placeholder="Objet ordinaire"
          value={data.rarity ?? ""}
          onChange={(rarity) => set({ rarity: rarity || undefined })}
          options={RARITIES}
        />
        <label className="flex items-center gap-1">
          <input
            type="checkbox"
            checked={data.requiresAttunement}
            onChange={(event) => set({ requiresAttunement: event.target.checked })}
          />
          Demande une harmonisation
        </label>
      </Row>

      {data.kind === "weapon" && (
        <>
          <Row label="Catégorie">
            <Select
              aria-label="Catégorie d'arme"
              value={data.category}
              onChange={(category) => set({ category: category as "simple" | "martial" })}
              options={[
                { value: "simple", label: CATEGORY_NAMES.simple ?? "Arme courante" },
                { value: "martial", label: CATEGORY_NAMES.martial ?? "Arme de guerre" },
              ]}
            />
            <label className="flex items-center gap-1">
              <input
                type="checkbox"
                checked={data.ranged}
                onChange={(event) => set({ ranged: event.target.checked })}
              />
              À distance
            </label>
          </Row>
          <Row label="Dégâts">
            <input
              aria-label="Dés de dégâts"
              className={`${field} w-20`}
              placeholder="1d8"
              value={data.damage?.dice ?? ""}
              onChange={(event) =>
                set({
                  damage: event.target.value
                    ? { dice: event.target.value.trim(), type: data.damage?.type ?? "slashing" }
                    : undefined,
                })
              }
            />
            <Select
              aria-label="Type de dégâts"
              value={data.damage?.type ?? "slashing"}
              onChange={(type) => set({ damage: { dice: data.damage?.dice ?? "1d6", type } })}
              options={Object.entries(DAMAGE_TYPES).map(([value, label]) => ({ value, label }))}
            />
            <span className="text-neutral-600">à deux mains</span>
            <input
              aria-label="Dés à deux mains"
              className={`${field} w-20`}
              placeholder="—"
              value={data.versatileDice ?? ""}
              onChange={(event) => set({ versatileDice: event.target.value.trim() || undefined })}
            />
          </Row>
          <Row label="Portée (m)">
            <NumberField
              label="Portée normale en mètres"
              step={1.5}
              value={data.range ? round(data.range.normal * METERS_PER_FOOT) : undefined}
              onChange={(meters) =>
                set({
                  range:
                    meters === undefined
                      ? undefined
                      : { ...data.range, normal: Math.round(meters / METERS_PER_FOOT) },
                })
              }
            />
            <span className="text-neutral-600">longue</span>
            <NumberField
              label="Portée longue en mètres"
              step={1.5}
              value={
                data.range?.long !== undefined
                  ? round(data.range.long * METERS_PER_FOOT)
                  : undefined
              }
              onChange={(meters) =>
                set({
                  range: {
                    normal: data.range?.normal ?? 5,
                    ...(meters === undefined ? {} : { long: Math.round(meters / METERS_PER_FOOT) }),
                  },
                })
              }
            />
          </Row>
          <Row label="Bonus magique">
            <NumberField
              label="Bonus magique"
              min={0}
              value={data.magicBonus}
              onChange={(magicBonus) => set({ magicBonus: magicBonus ?? 0 })}
            />
          </Row>
          <div className="flex flex-wrap gap-3 pl-42 text-sm">
            {Object.entries(WEAPON_PROPERTIES).map(([property, label]) => (
              <label key={property} className="flex items-center gap-1">
                <input
                  type="checkbox"
                  checked={data.properties.includes(property)}
                  onChange={(event) =>
                    set({
                      properties: event.target.checked
                        ? [...data.properties, property]
                        : data.properties.filter((existing) => existing !== property),
                    })
                  }
                />
                {label}
              </label>
            ))}
          </div>
        </>
      )}

      {data.kind === "armor" && (
        <>
          <Row label="Catégorie">
            <Select
              aria-label="Catégorie d'armure"
              value={data.category}
              onChange={(category) => set({ category: category as "light" | "medium" | "heavy" })}
              options={["light", "medium", "heavy"].map((value) => ({
                value,
                label: CATEGORY_NAMES[value] ?? value,
              }))}
            />
          </Row>
          <Row label="Classe d'armure">
            <NumberField
              label="CA de base"
              min={1}
              value={data.ac}
              onChange={(ac) => set({ ac: ac ?? 10 })}
            />
            <span className="text-neutral-600">Dextérité</span>
            <Select
              aria-label="Bonus de Dextérité"
              value={data.dexCap === undefined ? "" : String(data.dexCap)}
              onChange={(cap) => set({ dexCap: cap === "" ? undefined : Number(cap) })}
              options={[
                { value: "", label: "sans limite" },
                { value: "2", label: "+2 au plus" },
                { value: "0", label: "aucune" },
              ]}
            />
          </Row>
          <Row label="Contraintes">
            <span className="text-neutral-600">Force minimale</span>
            <NumberField
              label="Force minimale"
              value={data.strMinimum}
              onChange={(strMinimum) => set({ strMinimum })}
            />
            <label className="flex items-center gap-1">
              <input
                type="checkbox"
                checked={data.stealthDisadvantage}
                onChange={(event) => set({ stealthDisadvantage: event.target.checked })}
              />
              Désavantage en Discrétion
            </label>
          </Row>
        </>
      )}

      {data.kind === "shield" && (
        <Row label="Bonus à la CA">
          <NumberField
            label="Bonus à la CA"
            min={1}
            value={data.ac}
            onChange={(ac) => set({ ac: ac ?? 2 })}
          />
        </Row>
      )}

      <Row label="Contenant">
        <label className="flex items-center gap-1">
          <input
            type="checkbox"
            checked={Boolean(data.container)}
            onChange={(event) =>
              set({
                container: event.target.checked
                  ? { weightlessContents: false, external: false }
                  : undefined,
              })
            }
          />
          Peut contenir d'autres objets
        </label>
        {data.container && (
          <>
            <span className="text-neutral-600">capacité (kg)</span>
            <NumberField
              label="Capacité en kilogrammes"
              value={
                data.container.capacity !== undefined
                  ? round(data.container.capacity * KG_PER_POUND)
                  : undefined
              }
              onChange={(kg) =>
                set({
                  container: {
                    ...data.container!,
                    capacity: kg === undefined ? undefined : kg / KG_PER_POUND,
                  },
                })
              }
            />
            <label className="flex items-center gap-1">
              <input
                type="checkbox"
                checked={data.container.weightlessContents}
                onChange={(event) =>
                  set({
                    container: { ...data.container!, weightlessContents: event.target.checked },
                  })
                }
              />
              contenu sans poids
            </label>
            <label className="flex items-center gap-1">
              <input
                type="checkbox"
                checked={data.container.external}
                onChange={(event) =>
                  set({ container: { ...data.container!, external: event.target.checked } })
                }
              />
              non porté (monture, chariot)
            </label>
          </>
        )}
      </Row>

      <div>
        <p className="mb-1 text-sm text-neutral-600">Description</p>
        <TextArea
          label="Description de l'objet"
          value={data.description}
          onChange={(description) => set({ description })}
        />
      </div>
      <div>
        <p className="mb-1 text-sm text-neutral-600">
          Effets quand l'objet est équipé
          {data.requiresAttunement && " (pensez à la condition « Si harmonisé »)"}
        </p>
        <EffectsEditor forItem effects={data.effects} onChange={(effects) => set({ effects })} />
      </div>
    </div>
  );
}

const SCHOOLS = [
  { value: "abjuration", label: "Abjuration" },
  { value: "conjuration", label: "Invocation" },
  { value: "divination", label: "Divination" },
  { value: "enchantment", label: "Enchantement" },
  { value: "evocation", label: "Évocation" },
  { value: "illusion", label: "Illusion" },
  { value: "necromancy", label: "Nécromancie" },
  { value: "transmutation", label: "Transmutation" },
];

/** Données d'un sort neuf. */
export function blankSpell(): SpellData {
  return {
    level: 1,
    school: "evocation",
    castingTime: frenchText("1 action"),
    range: frenchText("18 mètres"),
    duration: frenchText("Instantanée"),
    components: ["V", "S"],
    concentration: false,
    ritual: false,
    description: frenchText(""),
    classes: [],
  };
}

export function SpellEditor({
  data,
  onChange,
  classes,
}: {
  data: SpellData;
  onChange(data: SpellData): void;
  /** Classes qui peuvent apprendre le sort : identifiant et nom. */
  classes: readonly { value: string; label: string }[];
}) {
  const set = (changes: Partial<SpellData>) => onChange({ ...data, ...changes });
  const text = (key: "castingTime" | "range" | "duration", label: string, placeholder: string) => (
    <Row label={label}>
      <input
        aria-label={label}
        className={`${field} w-56`}
        placeholder={placeholder}
        value={localize(data[key])}
        onChange={(event) => set({ [key]: frenchText(event.target.value) })}
      />
    </Row>
  );

  return (
    <div className="flex flex-col gap-3">
      <Row label="Niveau">
        <Select
          aria-label="Niveau du sort"
          value={String(data.level)}
          onChange={(level) => set({ level: Number(level) })}
          options={Array.from({ length: 10 }, (_, level) => ({
            value: String(level),
            label: level === 0 ? "Sort mineur" : `Niveau ${level}`,
          }))}
        />
        <Select
          aria-label="École de magie"
          value={data.school}
          onChange={(school) => set({ school })}
          options={SCHOOLS}
        />
      </Row>
      {text("castingTime", "Temps d'incantation", "1 action")}
      {text("range", "Portée", "18 mètres")}
      {text("duration", "Durée", "Concentration, jusqu'à 1 minute")}
      <Row label="Composantes">
        {(["V", "S", "M"] as const).map((component) => (
          <label key={component} className="flex items-center gap-1">
            <input
              type="checkbox"
              checked={data.components.includes(component)}
              onChange={(event) =>
                set({
                  components: event.target.checked
                    ? [...data.components, component]
                    : data.components.filter((existing) => existing !== component),
                  ...(component === "M" && !event.target.checked ? { material: undefined } : {}),
                })
              }
            />
            {component}
          </label>
        ))}
        {data.components.includes("M") && (
          <input
            aria-label="Composantes matérielles"
            className={`${field} min-w-56 flex-1`}
            placeholder="une plume de hibou"
            value={localize(data.material)}
            onChange={(event) =>
              set({ material: event.target.value ? frenchText(event.target.value) : undefined })
            }
          />
        )}
      </Row>
      <Row label="Particularités">
        <label className="flex items-center gap-1">
          <input
            type="checkbox"
            checked={data.concentration}
            onChange={(event) => set({ concentration: event.target.checked })}
          />
          Concentration
        </label>
        <label className="flex items-center gap-1">
          <input
            type="checkbox"
            checked={data.ritual}
            onChange={(event) => set({ ritual: event.target.checked })}
          />
          Rituel
        </label>
      </Row>
      <div>
        <p className="mb-1 text-sm text-neutral-600">Classes qui peuvent l'apprendre</p>
        <div className="flex flex-wrap gap-3 text-sm">
          {classes.map((option) => (
            <label key={option.value} className="flex items-center gap-1">
              <input
                type="checkbox"
                checked={data.classes.includes(option.value)}
                onChange={(event) =>
                  set({
                    classes: event.target.checked
                      ? [...data.classes, option.value]
                      : data.classes.filter((existing) => existing !== option.value),
                  })
                }
              />
              {option.label}
            </label>
          ))}
        </div>
      </div>
      <div>
        <p className="mb-1 text-sm text-neutral-600">Description</p>
        <TextArea
          label="Description du sort"
          rows={6}
          value={data.description}
          onChange={(description) => set({ description: description ?? frenchText("") })}
        />
      </div>
      <div>
        <p className="mb-1 text-sm text-neutral-600">Aux niveaux supérieurs</p>
        <TextArea
          label="Effet aux niveaux supérieurs"
          rows={2}
          value={data.higherLevels}
          onChange={(higherLevels) => set({ higherLevels })}
        />
      </div>
    </div>
  );
}
