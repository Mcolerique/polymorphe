/**
 * Le workshop de D&D 5e : types créables, éditeurs, contrôles avant envoi et
 * affichage des entrées.
 */
import { useEffect, useState } from "react";
import type { Effect } from "@polymorphe/dnd5e";
import type { WorkshopEntry } from "../api.ts";
import { loadContent } from "../content.ts";
import { localize } from "../i18n.ts";
import type { WorkshopModule } from "../systems/types.ts";
import {
  blankClass,
  blankSubclass,
  ClassDetails,
  ClassEditor,
  SubclassDetails,
  SubclassEditor,
  subclassProblems,
  type ClassData,
  type ParentClass,
  type SubclassData,
} from "./classEditors.tsx";
import { ItemDetails, RaceDetails, SpellDetails, SubraceDetails } from "./dnd5eDetails.tsx";
import {
  blankItem,
  blankSpell,
  ItemEditor,
  SpellEditor,
  type ItemData,
  type SpellData,
} from "./editors.tsx";
import { effectProblems } from "./EffectsEditor.tsx";
import {
  BackgroundDetails,
  BackgroundEditor,
  blankBackground,
  blankFeat,
  FeatDetails,
  FeatEditor,
  featProblems,
  type BackgroundData,
  type FeatData,
} from "./featEditors.tsx";
import { featureProblems } from "./FeaturesEditor.tsx";
import { startingEquipmentProblems } from "./StartingEquipmentEditor.tsx";
import { DND5E_ID, TYPE_NAMES } from "./labels.ts";
import {
  blankMonster,
  MonsterEditor,
  monsterProblems,
  StatBlock,
  type MonsterData,
} from "./monsters.tsx";
import {
  blankRace,
  blankSubrace,
  RaceEditor,
  SubraceEditor,
  type RaceData,
  type SubraceData,
} from "./raceEditors.tsx";
import { t } from "../translate.ts";

/** Une liste déroulante : valeur et libellé. */
type Option = { value: string; label: string };

/** Listes dont les éditeurs ont besoin. */
type Options = {
  /** Classes du contenu, pour l'éditeur de sorts. */
  classes: Option[];
  /** Races du contenu, pour l'éditeur de sous-races. */
  races: Option[];
  /** Ce que l'éditeur de sous-classes doit savoir de chaque classe. */
  classInfo: Record<string, ParentClass>;
  /** Objets ordinaires (non magiques), pour l'équipement de départ. */
  items: Option[];
};

/** Options d'une liste déroulante pour les entrées d'un type du contenu. */
async function optionsOf(type: string): Promise<Option[]> {
  const content = await loadContent(DND5E_ID);
  return content
    .filter((entry) => entry.type === type)
    .map((entry) => ({ value: entry.id, label: localize(entry.name) }))
    .sort((a, b) => a.label.localeCompare(b.label, "fr"));
}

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
  const { classes, races, classInfo, items } = options as Options;
  if (type === "spell") {
    return <SpellEditor data={data as SpellData} onChange={onChange} classes={classes} />;
  }
  if (type === "race") return <RaceEditor data={data as RaceData} onChange={onChange} />;
  if (type === "subrace") {
    return <SubraceEditor data={data as SubraceData} onChange={onChange} races={races} />;
  }
  if (type === "class") {
    return <ClassEditor data={data as ClassData} onChange={onChange} items={items} />;
  }
  if (type === "subclass") {
    return (
      <SubclassEditor
        data={data as SubclassData}
        onChange={onChange}
        classes={classes}
        classInfo={classInfo}
      />
    );
  }
  if (type === "background") {
    return <BackgroundEditor data={data as BackgroundData} onChange={onChange} items={items} />;
  }
  if (type === "feat") return <FeatEditor data={data as FeatData} onChange={onChange} />;
  if (type === "monster") return <MonsterEditor data={data as MonsterData} onChange={onChange} />;
  return <ItemEditor data={data as ItemData} onChange={onChange} />;
}

/**
 * Nom d'une entrée parente (race d'une sous-race, classe d'une sous-classe),
 * cherché dans le contenu.
 */
function useParentName(id: string, fallback: string): string | undefined {
  const [name, setName] = useState<string>();
  useEffect(() => {
    let current = true;
    loadContent(DND5E_ID)
      .then((content) => {
        const parent = content.find((entry) => entry.id === id);
        if (current) setName(parent ? localize(parent.name) : fallback);
      })
      .catch(() => current && setName(fallback));
    // Une réponse arrivée après un changement de page est ignorée.
    return () => {
      current = false;
    };
  }, [id, fallback]);
  return name;
}

/** Une sous-race, avec le nom de sa race parente. */
function SubraceView({ data }: { data: SubraceData }) {
  const raceName = useParentName(data.raceId, t("race inconnue"));
  return <SubraceDetails data={data} raceName={raceName ?? "…"} />;
}

/** Une sous-classe, avec le nom de sa classe parente. */
function SubclassView({ data }: { data: SubclassData }) {
  const className = useParentName(data.classId, t("classe inconnue"));
  return <SubclassDetails data={data} className={className ?? "…"} />;
}

/** Résumé lisible d'une entrée, selon son type. */
function Details({ entry }: { entry: WorkshopEntry }) {
  if (entry.type === "item") return <ItemDetails data={entry.data as ItemData} />;
  if (entry.type === "spell") return <SpellDetails data={entry.data as SpellData} />;
  if (entry.type === "race") return <RaceDetails data={entry.data as RaceData} />;
  if (entry.type === "subrace") return <SubraceView data={entry.data as SubraceData} />;
  if (entry.type === "class") return <ClassDetails data={entry.data as ClassData} />;
  if (entry.type === "subclass") return <SubclassView data={entry.data as SubclassData} />;
  if (entry.type === "background") return <BackgroundDetails data={entry.data as BackgroundData} />;
  if (entry.type === "feat") return <FeatDetails data={entry.data as FeatData} />;
  if (entry.type === "monster") return <StatBlock data={entry.data as MonsterData} />;
  return null;
}

export const dnd5eWorkshop: WorkshopModule = {
  types: [
    {
      type: "item",
      plural: t("Objets"),
      createLabel: t("Créer un objet"),
      newTitle: t("Nouvel objet"),
    },
    {
      type: "spell",
      plural: t("Sorts"),
      createLabel: t("Créer un sort"),
      newTitle: t("Nouveau sort"),
    },
    {
      type: "race",
      plural: t("Races"),
      createLabel: t("Créer une race"),
      newTitle: t("Nouvelle race"),
    },
    {
      type: "subrace",
      plural: t("Sous-races"),
      createLabel: t("Créer une sous-race"),
      newTitle: t("Nouvelle sous-race"),
    },
    {
      type: "class",
      plural: t("Classes"),
      createLabel: t("Créer une classe"),
      newTitle: t("Nouvelle classe"),
    },
    {
      type: "subclass",
      plural: t("Sous-classes"),
      createLabel: t("Créer une sous-classe"),
      newTitle: t("Nouvelle sous-classe"),
    },
    {
      type: "background",
      plural: t("Historiques"),
      createLabel: t("Créer un historique"),
      newTitle: t("Nouvel historique"),
    },
    { type: "feat", plural: t("Dons"), createLabel: t("Créer un don"), newTitle: t("Nouveau don") },
    {
      type: "monster",
      plural: t("PNJ/monstres"),
      createLabel: t("Créer un PNJ/monstre"),
      newTitle: t("Nouveau PNJ/monstre"),
    },
  ],
  typeNames: TYPE_NAMES,
  imageTypes: ["monster"],
  officialLabel: t("Contenu officiel (SRD)"),

  blank(type) {
    if (type === "spell") return blankSpell();
    if (type === "race") return blankRace();
    if (type === "subrace") return blankSubrace();
    if (type === "class") return blankClass();
    if (type === "subclass") return blankSubclass();
    if (type === "background") return blankBackground();
    if (type === "feat") return blankFeat();
    if (type === "monster") return blankMonster();
    return blankItem();
  },

  async loadOptions(): Promise<Options> {
    const [classes, races, content] = await Promise.all([
      optionsOf("class"),
      optionsOf("race"),
      loadContent(DND5E_ID),
    ]);
    const classInfo: Record<string, ParentClass> = {};
    for (const entry of content) {
      if (entry.type !== "class") continue;
      classInfo[entry.id] = {
        ...(entry.data.subclassLevel && { subclassLevel: entry.data.subclassLevel }),
        ...(entry.data.spellcasting && { spellcasting: entry.data.spellcasting }),
      };
    }
    const items = content
      .filter((entry) => entry.type === "item" && !entry.data.rarity)
      .map((entry) => ({ value: entry.id, label: localize(entry.name) }))
      .sort((a, b) => a.label.localeCompare(b.label, "fr"));
    return { classes, races, classInfo, items };
  },

  Editor,

  problems(type, data) {
    if (type === "item") return effectProblems((data as ItemData).effects as Effect[]);
    if (type === "spell") {
      return localize((data as SpellData).description).trim()
        ? []
        : [t("Décrivez ce que fait le sort.")];
    }
    if (type === "race") return featureProblems((data as RaceData).features);
    if (type === "subrace") {
      const subrace = data as SubraceData;
      return [
        ...featureProblems(subrace.features),
        ...(subrace.raceId ? [] : [t("Choisissez la race parente.")]),
      ];
    }
    if (type === "class") {
      const cls = data as ClassData;
      return [
        ...featureProblems(cls.features),
        ...startingEquipmentProblems(cls.startingEquipment),
      ];
    }
    if (type === "subclass") {
      const subclass = data as SubclassData;
      return [...featureProblems(subclass.features), ...subclassProblems(subclass)];
    }
    if (type === "background") {
      const background = data as BackgroundData;
      return [
        ...featureProblems(background.features),
        ...startingEquipmentProblems(background.startingEquipment),
      ];
    }
    if (type === "feat") {
      const feat = data as FeatData;
      return [...featureProblems(feat.features), ...featProblems(feat)];
    }
    if (type === "monster") return monsterProblems(data as MonsterData);
    return [];
  },

  Details,
};
