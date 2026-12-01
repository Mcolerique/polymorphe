/**
 * Éditeurs de races et de sous-races : quelques caractéristiques générales,
 * puis des capacités avec leurs effets et leurs choix.
 */
import type { EntryOf } from "@polymorphe/dnd5e";
import { localize } from "../i18n.ts";
import { Select } from "../ui.tsx";
import { frenchText } from "./editors.tsx";
import { FeaturesEditor } from "./FeaturesEditor.tsx";
import { t } from "../translate.ts";

export type RaceData = EntryOf<"race">["data"];
export type SubraceData = EntryOf<"subrace">["data"];

/** Un pied vaut 30 cm : 30 pieds donnent 9 mètres. */
const METERS_PER_FOOT = 0.3;

export const SIZES = [
  { value: "tiny", label: t("Très petite") },
  { value: "small", label: t("Petite") },
  { value: "medium", label: t("Moyenne") },
  { value: "large", label: t("Grande") },
];

const field = "rounded-md border border-neutral-300 px-2 py-1 text-sm";

/** Données d'une race neuve : les capacités que presque toutes les races ont. */
export function blankRace(): RaceData {
  return {
    speed: 30,
    size: "medium",
    features: [
      {
        id: "ability-scores",
        name: frenchText(t("Augmentation de caractéristiques")),
        level: 1,
        effects: [],
        choices: [],
      },
      {
        id: "languages",
        name: frenchText(t("Langues")),
        level: 1,
        effects: [{ type: "grant", kind: "language", value: "common" }],
        choices: [],
      },
    ],
  };
}

export function blankSubrace(): SubraceData {
  return {
    raceId: "",
    features: [
      {
        id: "ability-scores",
        name: frenchText(t("Augmentation de caractéristiques")),
        level: 1,
        effects: [],
        choices: [],
      },
    ],
  };
}

/** Description générale, commune aux deux éditeurs. */
function Description({
  value,
  onChange,
}: {
  value: RaceData["description"];
  onChange(value: RaceData["description"]): void;
}) {
  return (
    <label className="flex flex-col gap-1 text-sm">
      <span className="text-neutral-600">{t("Description")}</span>
      <textarea
        aria-label={t("Description")}
        rows={3}
        className={`${field} w-full`}
        value={localize(value)}
        onChange={(event) =>
          onChange(event.target.value ? frenchText(event.target.value) : undefined)
        }
      />
    </label>
  );
}

export function RaceEditor({ data, onChange }: { data: RaceData; onChange(data: RaceData): void }) {
  const set = (changes: Partial<RaceData>) => onChange({ ...data, ...changes });
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-4 text-sm">
        <label className="flex items-center gap-2">
          <span className="text-neutral-600">{t("Vitesse")}</span>
          <input
            type="number"
            step={1.5}
            min={0}
            aria-label={t("Vitesse en mètres")}
            className={`${field} w-20 text-right`}
            value={Math.round(data.speed * METERS_PER_FOOT * 10) / 10}
            onChange={(event) =>
              set({ speed: Math.round((Number(event.target.value) || 0) / METERS_PER_FOOT) })
            }
          />
          m
        </label>
        <label className="flex items-center gap-2">
          <span className="text-neutral-600">{t("Taille")}</span>
          <Select
            aria-label={t("Taille")}
            value={data.size ?? "medium"}
            onChange={(size) => set({ size })}
            options={SIZES}
          />
        </label>
      </div>
      <Description value={data.description} onChange={(description) => set({ description })} />
      <p className="text-sm font-medium">{t("Traits")}</p>
      <FeaturesEditor
        features={data.features}
        levelLabel={t("Dès le niveau")}
        onChange={(features) => set({ features })}
      />
    </div>
  );
}

export function SubraceEditor({
  data,
  onChange,
  races,
}: {
  data: SubraceData;
  onChange(data: SubraceData): void;
  /** Races parentes possibles : identifiant et nom. */
  races: readonly { value: string; label: string }[];
}) {
  const set = (changes: Partial<SubraceData>) => onChange({ ...data, ...changes });
  return (
    <div className="flex flex-col gap-3">
      <label className="flex items-center gap-2 text-sm">
        <span className="text-neutral-600">{t("Race parente")}</span>
        <Select
          aria-label={t("Race parente")}
          placeholder={t("Choisir une race")}
          value={data.raceId}
          onChange={(raceId) => set({ raceId })}
          options={races}
        />
      </label>
      <Description value={data.description} onChange={(description) => set({ description })} />
      <p className="text-sm font-medium">{t("Traits propres à la sous-race")}</p>
      <FeaturesEditor
        features={data.features}
        levelLabel={t("Dès le niveau")}
        onChange={(features) => set({ features })}
      />
    </div>
  );
}
