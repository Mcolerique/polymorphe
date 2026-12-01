/**
 * Éditeurs des dons et des historiques D&D 5e, et leur affichage.
 *
 * Un don : une description, des prérequis de caractéristiques et des
 * capacités. Ses capacités s'ajoutent au personnage quand il le prend, à la
 * place d'une amélioration de caractéristiques ou grâce à un trait racial.
 *
 * Un historique : une description et des capacités, en général ses maîtrises
 * (compétences, outils, langues) et son aptitude propre.
 */
import type { EntryOf } from "@polymorphe/dnd5e";
import { localize } from "../i18n.ts";
import { PrerequisitesField, prerequisitesText } from "./classEditors.tsx";
import { FeatureList } from "./dnd5eDetails.tsx";
import { frenchText, TextArea } from "./editors.tsx";
import { FeaturesEditor } from "./FeaturesEditor.tsx";
import {
  StartingEquipmentEditor,
  StartingEquipmentSummary,
  type ItemOption,
} from "./StartingEquipmentEditor.tsx";
import { t } from "../translate.ts";

export type FeatData = EntryOf<"feat">["data"];
export type BackgroundData = EntryOf<"background">["data"];

/** Un don neuf : sans prérequis ni capacités, la description suffit à le lire. */
export function blankFeat(): FeatData {
  return { prerequisites: [], features: [] };
}

/** Un historique neuf : ses maîtrises et son aptitude, comme ceux du SRD. */
export function blankBackground(): BackgroundData {
  return {
    features: [
      {
        id: "proficiencies",
        name: frenchText(t("Maîtrises")),
        description: frenchText(t("Deux compétences, et des outils ou des langues.")),
        level: 1,
        effects: [],
        choices: [],
      },
      {
        id: "feature",
        name: frenchText(t("Aptitude")),
        level: 1,
        effects: [],
        choices: [],
      },
    ],
  };
}

/** Champ de description, commun aux deux éditeurs. */
function Description({
  value,
  onChange,
}: {
  value: FeatData["description"];
  onChange(value: FeatData["description"]): void;
}) {
  return (
    <div className="flex flex-col gap-1 text-sm">
      <span className="text-neutral-600">{t("Description")}</span>
      <TextArea label={t("Description")} value={value} onChange={onChange} />
    </div>
  );
}

export function FeatEditor({ data, onChange }: { data: FeatData; onChange(data: FeatData): void }) {
  const set = (changes: Partial<FeatData>) => onChange({ ...data, ...changes });
  return (
    <div className="flex flex-col gap-3">
      <Description value={data.description} onChange={(description) => set({ description })} />
      <PrerequisitesField
        label={t("Prérequis")}
        value={data.prerequisites}
        onChange={(prerequisites) => set({ prerequisites })}
      />
      <p className="text-sm font-medium">{t("Capacités du don")}</p>
      <p className="text-xs text-neutral-500">
        {t(
          "Ce que le don change sur la fiche (caractéristique augmentée, maîtrise, ressource…). Un don purement descriptif peut n'en avoir aucun : sa description s'affiche sur la fiche.",
        )}
      </p>
      <FeaturesEditor
        features={data.features}
        levelLabel={t("Dès le niveau")}
        onChange={(features) => set({ features })}
      />
    </div>
  );
}

export function BackgroundEditor({
  data,
  onChange,
  items,
}: {
  data: BackgroundData;
  onChange(data: BackgroundData): void;
  /** Objets ordinaires du contenu, pour l'équipement de départ. */
  items: readonly ItemOption[];
}) {
  const set = (changes: Partial<BackgroundData>) => onChange({ ...data, ...changes });
  return (
    <div className="flex flex-col gap-3">
      <Description value={data.description} onChange={(description) => set({ description })} />
      <p className="text-sm font-medium">{t("Équipement de départ")}</p>
      <StartingEquipmentEditor
        value={data.startingEquipment}
        onChange={(startingEquipment) => set({ startingEquipment })}
        items={items}
      />
      <p className="text-sm font-medium">{t("Capacités de l'historique")}</p>
      <p className="text-xs text-neutral-500">
        {t(
          "Les maîtrises se donnent par des effets (compétences imposées) ou par des choix (langues au choix) ; l'aptitude propre à l'historique n'a souvent qu'une description.",
        )}
      </p>
      <FeaturesEditor
        features={data.features}
        levelLabel={t("Dès le niveau")}
        onChange={(features) => set({ features })}
      />
    </div>
  );
}

/** Ce qui manque à un don avant l'envoi : il doit au moins dire ce qu'il fait. */
export function featProblems(data: FeatData): string[] {
  return localize(data.description).trim() || data.features.length > 0
    ? []
    : [t("Décrivez ce que fait le don, ou ajoutez-lui une capacité.")];
}

/** Description, si elle existe. */
function DescriptionText({ value }: { value: FeatData["description"] }) {
  if (!value) return null;
  return <p className="mt-2 text-sm whitespace-pre-line text-neutral-700">{localize(value)}</p>;
}

export function FeatDetails({ data }: { data: FeatData }) {
  return (
    <>
      <p className="text-sm text-neutral-600">
        {data.prerequisites.length > 0
          ? t("Prérequis : {0}", [prerequisitesText(data.prerequisites)])
          : t("Sans prérequis")}
      </p>
      <DescriptionText value={data.description} />
      <FeatureList features={data.features} />
    </>
  );
}

export function BackgroundDetails({ data }: { data: BackgroundData }) {
  return (
    <>
      <DescriptionText value={data.description} />
      <StartingEquipmentSummary value={data.startingEquipment} />
      <FeatureList features={data.features} />
    </>
  );
}
