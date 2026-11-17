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
import { featureProblems } from "./FeaturesEditor.tsx";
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

/** Une liste déroulante : valeur et libellé. */
type Option = { value: string; label: string };

/** Listes dont les éditeurs ont besoin. */
type Options = {
  /** Classes du contenu, pour l'éditeur de sorts. */
  classes: Option[];
  /** Races du contenu, pour l'éditeur de sous-races. */
  races: Option[];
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
  const { classes, races } = options as Options;
  if (type === "spell") {
    return <SpellEditor data={data as SpellData} onChange={onChange} classes={classes} />;
  }
  if (type === "race") return <RaceEditor data={data as RaceData} onChange={onChange} />;
  if (type === "subrace") {
    return <SubraceEditor data={data as SubraceData} onChange={onChange} races={races} />;
  }
  if (type === "monster") return <MonsterEditor data={data as MonsterData} onChange={onChange} />;
  return <ItemEditor data={data as ItemData} onChange={onChange} />;
}

/** Une sous-race, avec le nom de sa race parente. */
function SubraceView({ data }: { data: SubraceData }) {
  const [raceName, setRaceName] = useState<string>();
  useEffect(() => {
    let current = true;
    loadContent(DND5E_ID)
      .then((content) => {
        const parent = content.find((entry) => entry.id === data.raceId);
        if (current) setRaceName(parent ? localize(parent.name) : "race inconnue");
      })
      .catch(() => current && setRaceName("race inconnue"));
    // Une réponse arrivée après un changement de page est ignorée.
    return () => {
      current = false;
    };
  }, [data.raceId]);
  return <SubraceDetails data={data} raceName={raceName ?? "…"} />;
}

/** Résumé lisible d'une entrée, selon son type. */
function Details({ entry }: { entry: WorkshopEntry }) {
  if (entry.type === "item") return <ItemDetails data={entry.data as ItemData} />;
  if (entry.type === "spell") return <SpellDetails data={entry.data as SpellData} />;
  if (entry.type === "race") return <RaceDetails data={entry.data as RaceData} />;
  if (entry.type === "subrace") return <SubraceView data={entry.data as SubraceData} />;
  if (entry.type === "monster") return <StatBlock data={entry.data as MonsterData} />;
  return null;
}

export const dnd5eWorkshop: WorkshopModule = {
  types: [
    { type: "item", plural: "Objets", createLabel: "Créer un objet", newTitle: "Nouvel objet" },
    { type: "spell", plural: "Sorts", createLabel: "Créer un sort", newTitle: "Nouveau sort" },
    { type: "race", plural: "Races", createLabel: "Créer une race", newTitle: "Nouvelle race" },
    {
      type: "subrace",
      plural: "Sous-races",
      createLabel: "Créer une sous-race",
      newTitle: "Nouvelle sous-race",
    },
    {
      type: "monster",
      plural: "Monstres",
      createLabel: "Créer un monstre",
      newTitle: "Nouveau monstre",
    },
  ],
  typeNames: TYPE_NAMES,
  officialLabel: "Contenu officiel (SRD)",

  blank(type) {
    if (type === "spell") return blankSpell();
    if (type === "race") return blankRace();
    if (type === "subrace") return blankSubrace();
    if (type === "monster") return blankMonster();
    return blankItem();
  },

  async loadOptions(): Promise<Options> {
    const [classes, races] = await Promise.all([optionsOf("class"), optionsOf("race")]);
    return { classes, races };
  },

  Editor,

  problems(type, data) {
    if (type === "item") return effectProblems((data as ItemData).effects as Effect[]);
    if (type === "spell") {
      return localize((data as SpellData).description).trim()
        ? []
        : ["Décrivez ce que fait le sort."];
    }
    if (type === "race") return featureProblems((data as RaceData).features);
    if (type === "subrace") {
      const subrace = data as SubraceData;
      return [
        ...featureProblems(subrace.features),
        ...(subrace.raceId ? [] : ["Choisissez la race parente."]),
      ];
    }
    if (type === "monster") return monsterProblems(data as MonsterData);
    return [];
  },

  Details,
};
