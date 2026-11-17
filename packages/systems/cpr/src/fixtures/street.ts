/**
 * Contenu inventé pour les tests : aucune valeur ne vient du livre. Les noms
 * et les chiffres servent seulement à exercer les règles du moteur.
 */
import { createContentPack } from "@polymorphe/core";
import { contentEntrySchema, type CprContentEntry, type CprContentInput } from "../content.ts";

const RAW: CprContentInput[] = [
  {
    type: "weapon",
    id: "weapon:test-pistol",
    revision: 1,
    name: { en: "Test pistol", fr: "Pistolet d'essai" },
    data: { skill: "handgun", damage: "2d6", rof: 2, magazine: 10, attackBonus: 1 },
  },
  {
    type: "weapon",
    id: "weapon:test-blade",
    revision: 1,
    name: { en: "Test blade", fr: "Lame d'essai" },
    data: { skill: "martial_arts", damage: "1d6", rof: 2 },
  },
  {
    type: "armor",
    id: "armor:test-jacket",
    revision: 1,
    name: { en: "Test jacket", fr: "Veste d'essai" },
    data: { location: "body", sp: 9 },
  },
  {
    type: "armor",
    id: "armor:test-plate",
    revision: 1,
    name: { en: "Test plate", fr: "Plastron d'essai" },
    data: { location: "body", sp: 14, penalty: 3 },
  },
  {
    type: "armor",
    id: "armor:test-helmet",
    revision: 1,
    name: { en: "Test helmet", fr: "Casque d'essai" },
    data: { location: "head", sp: 9 },
  },
  {
    type: "cyberware",
    id: "cyberware:test-link",
    revision: 1,
    name: { en: "Test link", fr: "Câblage d'essai" },
    data: {
      category: "neuralware",
      humanityLoss: { fixed: 5, dice: "2d4" },
      foundation: true,
      slots: 2,
    },
  },
  {
    type: "cyberware",
    id: "cyberware:test-reflex",
    revision: 1,
    name: { en: "Test reflex booster", fr: "Accélérateur d'essai" },
    data: {
      category: "neuralware",
      humanityLoss: { fixed: 6 },
      requiresFoundation: true,
      effects: [{ type: "bonus", target: "initiative", value: "3" }],
    },
  },
  {
    type: "cyberware",
    id: "cyberware:test-chip",
    revision: 1,
    name: { en: "Test skill chip", fr: "Puce d'essai" },
    data: {
      category: "neuralware",
      humanityLoss: { fixed: 3 },
      requiresFoundation: true,
      effects: [{ type: "base", target: "skill:pick_lock", value: "4" }],
    },
  },
  {
    type: "cyberware",
    id: "cyberware:test-ear",
    revision: 1,
    name: { en: "Test ear", fr: "Oreille d'essai" },
    data: {
      category: "internal",
      humanityLoss: { fixed: 4 },
      effects: [{ type: "bonus", target: "skill:perception", value: "1" }],
    },
  },
  {
    type: "cyberware",
    id: "cyberware:test-glow",
    revision: 1,
    name: { en: "Test glow tattoo", fr: "Tatouage d'essai" },
    data: { category: "fashionware", humanityLoss: { fixed: 0 } },
  },
  {
    type: "cyberware",
    id: "cyberware:test-frame",
    revision: 1,
    name: { en: "Test frame", fr: "Châssis d'essai" },
    data: {
      category: "borgware",
      humanityLoss: { fixed: 8 },
      effects: [{ type: "bonus", target: "hp", value: "stat.body" }],
    },
  },
  {
    type: "gear",
    id: "gear:test-agent",
    revision: 1,
    name: { en: "Test agent", fr: "Agent d'essai" },
    data: { price: 100 },
  },
];

/** Les entrées, validées comme le serait du contenu du workshop. */
export const STREET_ENTRIES: CprContentEntry[] = RAW.map((entry) =>
  contentEntrySchema.parse(entry),
);
export const STREET = createContentPack(STREET_ENTRIES);

/** Référence à la première révision d'une entrée de test. */
export function ref(id: string) {
  return { id, revision: 1 };
}
