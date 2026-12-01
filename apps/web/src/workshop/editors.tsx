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
import { t } from "../translate.ts";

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
  { value: "gear", label: t("Objet divers") },
  { value: "weapon", label: t("Arme") },
  { value: "armor", label: t("Armure") },
  { value: "shield", label: t("Bouclier") },
];

const RARITIES = [
  { value: "common", label: t("Courant") },
  { value: "uncommon", label: t("Peu courant") },
  { value: "rare", label: t("Rare") },
  { value: "very-rare", label: t("Très rare") },
  { value: "legendary", label: t("Légendaire") },
  { value: "artifact", label: t("Artefact") },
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
      <Row label={t("Genre")}>
        <Select
          aria-label={t("Genre d'objet")}
          value={data.kind}
          onChange={(kind) => onChange(switchKind(data, kind))}
          options={KINDS}
        />
      </Row>
      <Row label={t("Poids (kg)")}>
        <NumberField
          label={t("Poids en kilogrammes")}
          step={0.1}
          value={round(data.weight * KG_PER_POUND)}
          onChange={(kg) => set({ weight: (kg ?? 0) / KG_PER_POUND })}
        />
      </Row>
      <Row label={t("Prix")}>
        <NumberField
          label={t("Prix")}
          value={data.cost?.quantity}
          onChange={(quantity) =>
            set({
              cost:
                quantity === undefined ? undefined : { quantity, unit: data.cost?.unit ?? "gp" },
            })
          }
        />
        <Select
          aria-label={t("Monnaie")}
          value={data.cost?.unit ?? "gp"}
          onChange={(unit) => set({ cost: { quantity: data.cost?.quantity ?? 0, unit } })}
          options={[
            { value: "pp", label: "pp" },
            { value: "gp", label: t("po") },
            { value: "ep", label: t("pe") },
            { value: "sp", label: t("pa") },
            { value: "cp", label: t("pc") },
          ]}
        />
      </Row>
      <Row label={t("Rareté")}>
        <Select
          aria-label={t("Rareté")}
          placeholder={t("Objet ordinaire")}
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
          {t("Demande une harmonisation")}
        </label>
      </Row>

      {data.kind === "weapon" && (
        <>
          <Row label={t("Catégorie")}>
            <Select
              aria-label={t("Catégorie d'arme")}
              value={data.category}
              onChange={(category) => set({ category: category as "simple" | "martial" })}
              options={[
                { value: "simple", label: CATEGORY_NAMES.simple ?? t("Arme courante") },
                { value: "martial", label: CATEGORY_NAMES.martial ?? t("Arme de guerre") },
              ]}
            />
            <label className="flex items-center gap-1">
              <input
                type="checkbox"
                checked={data.ranged}
                onChange={(event) => set({ ranged: event.target.checked })}
              />
              {t("À distance")}
            </label>
          </Row>
          <Row label={t("Dégâts")}>
            <input
              aria-label={t("Dés de dégâts")}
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
              aria-label={t("Type de dégâts")}
              value={data.damage?.type ?? "slashing"}
              onChange={(type) => set({ damage: { dice: data.damage?.dice ?? "1d6", type } })}
              options={Object.entries(DAMAGE_TYPES).map(([value, label]) => ({ value, label }))}
            />
            <span className="text-neutral-600">{t("à deux mains")}</span>
            <input
              aria-label={t("Dés à deux mains")}
              className={`${field} w-20`}
              placeholder="—"
              value={data.versatileDice ?? ""}
              onChange={(event) => set({ versatileDice: event.target.value.trim() || undefined })}
            />
          </Row>
          <Row label={t("Portée (m)")}>
            <NumberField
              label={t("Portée normale en mètres")}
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
            <span className="text-neutral-600">{t("longue")}</span>
            <NumberField
              label={t("Portée longue en mètres")}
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
          <Row label={t("Bonus magique")}>
            <NumberField
              label={t("Bonus magique")}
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
          <Row label={t("Catégorie")}>
            <Select
              aria-label={t("Catégorie d'armure")}
              value={data.category}
              onChange={(category) => set({ category: category as "light" | "medium" | "heavy" })}
              options={["light", "medium", "heavy"].map((value) => ({
                value,
                label: CATEGORY_NAMES[value] ?? value,
              }))}
            />
          </Row>
          <Row label={t("Classe d'armure")}>
            <NumberField
              label={t("CA de base")}
              min={1}
              value={data.ac}
              onChange={(ac) => set({ ac: ac ?? 10 })}
            />
            <span className="text-neutral-600">{t("Dextérité")}</span>
            <Select
              aria-label={t("Bonus de Dextérité")}
              value={data.dexCap === undefined ? "" : String(data.dexCap)}
              onChange={(cap) => set({ dexCap: cap === "" ? undefined : Number(cap) })}
              options={[
                { value: "", label: t("sans limite") },
                { value: "2", label: t("+2 au plus") },
                { value: "0", label: "aucune" },
              ]}
            />
          </Row>
          <Row label={t("Contraintes")}>
            <span className="text-neutral-600">{t("Force minimale")}</span>
            <NumberField
              label={t("Force minimale")}
              value={data.strMinimum}
              onChange={(strMinimum) => set({ strMinimum })}
            />
            <label className="flex items-center gap-1">
              <input
                type="checkbox"
                checked={data.stealthDisadvantage}
                onChange={(event) => set({ stealthDisadvantage: event.target.checked })}
              />
              {t("Désavantage en Discrétion")}
            </label>
          </Row>
        </>
      )}

      {data.kind === "shield" && (
        <Row label={t("Bonus à la CA")}>
          <NumberField
            label={t("Bonus à la CA")}
            min={1}
            value={data.ac}
            onChange={(ac) => set({ ac: ac ?? 2 })}
          />
        </Row>
      )}

      <Row label={t("Contenant")}>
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
          {t("Peut contenir d'autres objets")}
        </label>
        {data.container && (
          <>
            <span className="text-neutral-600">{t("capacité (kg)")}</span>
            <NumberField
              label={t("Capacité en kilogrammes")}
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
              {t("contenu sans poids")}
            </label>
            <label className="flex items-center gap-1">
              <input
                type="checkbox"
                checked={data.container.external}
                onChange={(event) =>
                  set({ container: { ...data.container!, external: event.target.checked } })
                }
              />
              {t("non porté (monture, chariot)")}
            </label>
          </>
        )}
      </Row>

      <div>
        <p className="mb-1 text-sm text-neutral-600">{t("Description")}</p>
        <TextArea
          label={t("Description de l'objet")}
          value={data.description}
          onChange={(description) => set({ description })}
        />
      </div>
      <div>
        <p className="mb-1 text-sm text-neutral-600">
          {t("Effets quand l'objet est équipé")}
          {data.requiresAttunement && t(" (pensez à la condition « Si harmonisé »)")}
        </p>
        <EffectsEditor forItem effects={data.effects} onChange={(effects) => set({ effects })} />
      </div>
    </div>
  );
}

const SCHOOLS = [
  { value: "abjuration", label: t("Abjuration") },
  { value: "conjuration", label: t("Invocation") },
  { value: "divination", label: t("Divination") },
  { value: "enchantment", label: t("Enchantement") },
  { value: "evocation", label: t("Évocation") },
  { value: "illusion", label: t("Illusion") },
  { value: "necromancy", label: t("Nécromancie") },
  { value: "transmutation", label: t("Transmutation") },
];

/** Données d'un sort neuf. */
export function blankSpell(): SpellData {
  return {
    level: 1,
    school: "evocation",
    castingTime: frenchText(t("1 action")),
    range: frenchText(t("18 mètres")),
    duration: frenchText(t("Instantanée")),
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
      <Row label={t("Niveau")}>
        <Select
          aria-label={t("Niveau du sort")}
          value={String(data.level)}
          onChange={(level) => set({ level: Number(level) })}
          options={Array.from({ length: 10 }, (_, level) => ({
            value: String(level),
            label: level === 0 ? t("Sort mineur") : t("Niveau {0}", [level]),
          }))}
        />
        <Select
          aria-label={t("École de magie")}
          value={data.school}
          onChange={(school) => set({ school })}
          options={SCHOOLS}
        />
      </Row>
      {text("castingTime", t("Temps d'incantation"), t("1 action"))}
      {text("range", t("Portée"), t("18 mètres"))}
      {text("duration", t("Durée"), t("Concentration, jusqu'à 1 minute"))}
      <Row label={t("Composantes")}>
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
            aria-label={t("Composantes matérielles")}
            className={`${field} min-w-56 flex-1`}
            placeholder={t("une plume de hibou")}
            value={localize(data.material)}
            onChange={(event) =>
              set({ material: event.target.value ? frenchText(event.target.value) : undefined })
            }
          />
        )}
      </Row>
      <Row label={t("Particularités")}>
        <label className="flex items-center gap-1">
          <input
            type="checkbox"
            checked={data.concentration}
            onChange={(event) => set({ concentration: event.target.checked })}
          />
          {t("Concentration")}
        </label>
        <label className="flex items-center gap-1">
          <input
            type="checkbox"
            checked={data.ritual}
            onChange={(event) => set({ ritual: event.target.checked })}
          />
          {t("Rituel")}
        </label>
      </Row>
      <div>
        <p className="mb-1 text-sm text-neutral-600">{t("Classes qui peuvent l'apprendre")}</p>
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
        <p className="mb-1 text-sm text-neutral-600">{t("Description")}</p>
        <TextArea
          label={t("Description du sort")}
          rows={6}
          value={data.description}
          onChange={(description) => set({ description: description ?? frenchText("") })}
        />
      </div>
      <div>
        <p className="mb-1 text-sm text-neutral-600">{t("Aux niveaux supérieurs")}</p>
        <TextArea
          label={t("Effet aux niveaux supérieurs")}
          rows={2}
          value={data.higherLevels}
          onChange={(higherLevels) => set({ higherLevels })}
        />
      </div>
    </div>
  );
}
