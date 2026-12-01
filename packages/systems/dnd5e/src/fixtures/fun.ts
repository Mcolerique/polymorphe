/**
 * Jeu de test : « Fun », Barde 5 / Ensorceleur 1, changelin, artiste.
 *
 * C'est une fiche réelle, dont toutes les valeurs attendues sont connues. Le
 * contenu ci-dessous se limite aux mécaniques nécessaires au calcul : il ne
 * remplace pas le contenu complet, qui viendra de l'import du SRD et du
 * workshop.
 */
import { createContentPack } from "@polymorphe/core";
import { characterSchema, type Dnd5eCharacter } from "../character.ts";
import { contentEntrySchema, type Dnd5eContentInput } from "../content.ts";
import { ABILITIES, SKILLS } from "../rules.ts";

const entries: Dnd5eContentInput[] = [
  {
    type: "race",
    id: "race:changeling",
    revision: 1,
    name: { en: "Changeling", fr: "Changelin" },
    data: {
      speed: 30,
      features: [
        {
          id: "ability-scores",
          name: { en: "Ability Score Increase", fr: "Augmentation de caractéristiques" },
          effects: [{ type: "bonus", target: "ability:cha", value: "2" }],
          choices: [
            {
              id: "ability",
              count: 1,
              options: ["str", "dex", "con", "int", "wis"],
              effects: [{ type: "bonus", target: "ability:$choice", value: "1" }],
            },
          ],
        },
        {
          id: "instincts",
          name: { en: "Changeling Instincts", fr: "Instincts de changelin" },
          choices: [
            {
              id: "skills",
              count: 2,
              options: ["deception", "insight", "intimidation", "persuasion"],
              effects: [{ type: "proficiency", target: "skill:$choice" }],
            },
          ],
        },
        {
          id: "languages",
          name: { en: "Languages", fr: "Langues" },
          effects: [{ type: "grant", kind: "language", value: "common" }],
          choices: [
            {
              id: "languages",
              count: 2,
              effects: [{ type: "grant", kind: "language", value: "$choice" }],
            },
          ],
        },
      ],
    },
  },
  {
    type: "background",
    id: "background:entertainer",
    revision: 1,
    name: { en: "Entertainer", fr: "Artiste" },
    data: {
      features: [
        {
          id: "proficiencies",
          name: { en: "Proficiencies", fr: "Maîtrises" },
          effects: [
            { type: "proficiency", target: "skill:acrobatics" },
            { type: "proficiency", target: "skill:performance" },
            { type: "proficiency", target: "tool:disguise-kit" },
          ],
          choices: [
            {
              id: "instrument",
              count: 1,
              effects: [{ type: "proficiency", target: "tool:$choice" }],
            },
          ],
        },
      ],
    },
  },
  {
    type: "class",
    id: "class:bard",
    revision: 1,
    name: { en: "Bard", fr: "Barde" },
    data: {
      hitDie: 8,
      spellcasting: { ability: "cha", progression: "full" },
      features: [
        {
          id: "starting-proficiencies",
          name: { en: "Proficiencies", fr: "Maîtrises" },
          only: "starting",
          effects: [
            { type: "proficiency", target: "save:dex" },
            { type: "proficiency", target: "save:cha" },
            { type: "proficiency", target: "armor:light" },
            { type: "proficiency", target: "weapon:simple" },
            { type: "proficiency", target: "weapon:hand-crossbow" },
            { type: "proficiency", target: "weapon:longsword" },
            { type: "proficiency", target: "weapon:rapier" },
            { type: "proficiency", target: "weapon:shortsword" },
          ],
          choices: [
            {
              id: "skills",
              count: 3,
              options: SKILLS,
              effects: [{ type: "proficiency", target: "skill:$choice" }],
            },
            {
              id: "instruments",
              count: 3,
              effects: [{ type: "proficiency", target: "tool:$choice" }],
            },
          ],
        },
        {
          id: "bardic-inspiration",
          name: { en: "Bardic Inspiration", fr: "Inspiration bardique" },
          effects: [
            {
              type: "resource",
              id: "bardic-inspiration",
              max: "max(1, mod.cha)",
              recharge: "long_rest",
            },
          ],
        },
        {
          id: "jack-of-all-trades",
          name: { en: "Jack of All Trades", fr: "Touche-à-tout" },
          level: 2,
          effects: [{ type: "flag", id: "jack-of-all-trades" }],
        },
        {
          id: "expertise",
          name: { en: "Expertise", fr: "Expertise" },
          level: 3,
          choices: [
            {
              id: "expertise",
              count: 2,
              options: SKILLS,
              effects: [{ type: "proficiency", target: "skill:$choice", level: "expertise" }],
            },
          ],
        },
        {
          id: "ability-score-improvement-4",
          name: { en: "Ability Score Improvement", fr: "Amélioration de caractéristiques" },
          level: 4,
          choices: [
            {
              id: "abilities",
              count: 2,
              options: [...ABILITIES],
              repeatable: true,
              effects: [{ type: "bonus", target: "ability:$choice", value: "1" }],
            },
          ],
        },
        {
          id: "font-of-inspiration",
          name: { en: "Font of Inspiration", fr: "Source d'inspiration" },
          level: 5,
          effects: [
            {
              type: "resource",
              id: "bardic-inspiration",
              max: "max(1, mod.cha)",
              recharge: "short_rest",
            },
          ],
        },
      ],
    },
  },
  {
    type: "subclass",
    id: "subclass:college-of-creation",
    revision: 1,
    name: { en: "College of Creation", fr: "Collège de la création" },
    data: { classId: "class:bard" },
  },
  {
    type: "class",
    id: "class:sorcerer",
    revision: 1,
    name: { en: "Sorcerer", fr: "Ensorceleur" },
    data: {
      hitDie: 6,
      spellcasting: { ability: "cha", progression: "full" },
      features: [
        {
          id: "starting-proficiencies",
          name: { en: "Proficiencies", fr: "Maîtrises" },
          only: "starting",
          effects: [
            { type: "proficiency", target: "save:con" },
            { type: "proficiency", target: "save:cha" },
          ],
        },
      ],
    },
  },
  {
    type: "item",
    id: "item:whip",
    revision: 1,
    name: { en: "Whip", fr: "Fouet" },
    data: {
      kind: "weapon",
      category: "martial",
      damage: { dice: "1d4", type: "slashing" },
      properties: ["finesse", "reach"],
      weight: 3,
    },
  },
  {
    type: "item",
    id: "item:leather-armor",
    revision: 1,
    name: { en: "Leather Armor", fr: "Armure de cuir" },
    data: { kind: "armor", category: "light", ac: 11, weight: 10 },
  },
  // Objets absents de la fiche, utilisés par les tests de règles.
  {
    type: "item",
    id: "item:shield",
    revision: 1,
    name: { en: "Shield", fr: "Bouclier" },
    data: { kind: "shield", weight: 6 },
  },
  {
    type: "item",
    id: "item:ring-of-protection",
    revision: 1,
    name: { en: "Ring of Protection", fr: "Anneau de protection" },
    data: {
      kind: "gear",
      requiresAttunement: true,
      effects: [
        { type: "bonus", target: "ac", value: "1" },
        ...ABILITIES.map((ability) => ({
          type: "bonus" as const,
          target: `save:${ability}`,
          value: "1",
        })),
      ],
    },
  },
];

/** Le contenu, validé par le schéma comme le sera le contenu réel. */
export const funContent = createContentPack(
  entries.map((entry) => contentEntrySchema.parse(entry)),
);

const bard = { id: "class:bard", revision: 1 };

/** Le personnage, tel qu'il serait stocké. */
export const fun: Dnd5eCharacter = characterSchema.parse({
  schemaVersion: 1,
  identity: {
    name: "Fun",
    description: "",
    backstory: "",
    notes: "",
    alignment: "",
    traits: "",
    ideals: "",
    bonds: "",
    flaws: "",
  },
  // Scores de base : la race et le niveau 4 de barde les amènent à ceux de la fiche.
  abilities: { str: 10, dex: 13, con: 14, int: 12, wis: 8, cha: 14 },
  race: {
    ref: { id: "race:changeling", revision: 1 },
    choices: { ability: ["dex"], skills: ["insight", "persuasion"], languages: ["orc"] },
  },
  subrace: null,
  background: {
    ref: { id: "background:entertainer", revision: 1 },
    choices: { instrument: ["flute"] },
  },
  levels: [
    // Barde 1. Les trois compétences de barde ne figurent pas sur la fiche.
    {
      class: bard,
      hp: { mode: "average", value: 8 },
      choices: { instruments: ["lute", "lyre", "drum"] },
    },
    { class: bard, hp: { mode: "rolled", value: 4 }, choices: {} },
    {
      class: bard,
      subclass: { id: "subclass:college-of-creation", revision: 1 },
      hp: { mode: "rolled", value: 3 },
      choices: { expertise: ["performance", "persuasion"] },
    },
    { class: bard, hp: { mode: "rolled", value: 5 }, choices: { abilities: ["cha", "cha"] } },
    { class: bard, hp: { mode: "rolled", value: 4 }, choices: {} },
    // Ensorceleur 1, pris en multiclassage.
    {
      class: { id: "class:sorcerer", revision: 1 },
      hp: { mode: "average", value: 4 },
      choices: {},
    },
  ],
  spells: [],
  inventory: [
    {
      instanceId: "whip",
      ref: { id: "item:whip", revision: 1 },
      quantity: 1,
      equipped: true,
      attuned: false,
    },
    {
      instanceId: "armor",
      ref: { id: "item:leather-armor", revision: 1 },
      quantity: 1,
      equipped: true,
      attuned: false,
    },
  ],
  currency: { pp: 0, gp: 0, ep: 0, sp: 0, cp: 0 },
  state: {
    hp: { current: 40, temp: 0 },
    hitDiceUsed: {},
    spellSlotsUsed: {},
    pactSlotsUsed: 0,
    resourcesUsed: {},
    deathSaves: { successes: 0, failures: 0 },
    conditions: [],
    inspiration: true,
  },
  // Le fouet n'est pas une arme de barde : la maîtrise a été accordée à part.
  customEffects: [
    { label: "MJ", effect: { type: "proficiency", target: "weapon:whip", level: "full" } },
  ],
  overrides: [],
});
