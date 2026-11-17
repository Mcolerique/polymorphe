import { describe, expect, it } from "vitest";
import type { Dnd5eContentEntry } from "@polymorphe/dnd5e";
import { feetToMeters, optionLabel, signed } from "../i18n.ts";
import { entryName, sourceLabel } from "./labels.ts";

/** Contenu minimal : une classe avec une aptitude, et un objet. */
const entries = [
  {
    type: "class",
    id: "class:bard",
    revision: 1,
    name: { en: "Bard", fr: "Barde" },
    data: {
      hitDie: 8,
      features: [
        {
          id: "expertise",
          name: { en: "Expertise" },
          level: 3,
          effects: [],
          choices: [],
        },
      ],
    },
  },
  {
    type: "item",
    id: "item:leather-armor",
    revision: 1,
    name: { en: "Leather Armor", fr: "Armure de cuir" },
    data: { kind: "gear", weight: 10, requiresAttunement: false, effects: [] },
  },
] as Dnd5eContentEntry[];
const find = (id: string) => entries.find((entry) => entry.id === id);

describe("sourceLabel", () => {
  it("traduit les sources du moteur", () => {
    expect(sourceLabel(find, "base")).toBe("Base");
    expect(sourceLabel(find, "hit-dice")).toBe("Dés de vie");
    expect(sourceLabel(find, "ability:dex")).toBe("Dextérité");
    expect(sourceLabel(find, "proficiency:expertise")).toBe("Expertise");
    expect(sourceLabel(find, "skill:perception")).toBe("Perception");
  });

  it("nomme une capacité par son entrée et son nom", () => {
    expect(sourceLabel(find, "class:bard#expertise")).toBe("Barde : Expertise");
    expect(sourceLabel(find, "item:leather-armor")).toBe("Armure de cuir");
  });

  it("reprend le libellé d'un ajustement manuel", () => {
    expect(sourceLabel(find, "custom:MJ")).toBe("MJ");
  });

  it("reste lisible quand le contenu est introuvable", () => {
    expect(sourceLabel(find, "class:unknown#some-feature")).toBe("Unknown");
    expect(entryName(find, "item:thieves-tools")).toBe("Thieves tools");
  });
});

describe("mise en forme", () => {
  it("écrit les bonus avec leur signe", () => {
    expect([2, 0, -1].map(signed)).toEqual(["+2", "+0", "−1"]);
  });

  it("convertit les pieds en mètres comme les livres français", () => {
    expect([30, 25, 5].map(feetToMeters)).toEqual([9, 7.5, 1.5]);
  });

  it("nomme les options de choix", () => {
    expect(optionLabel("skill:stealth")).toBe("Discrétion");
    expect(optionLabel("cha")).toBe("Charisme");
    expect(optionLabel("orc")).toBe("Orc");
    expect(optionLabel("tool:thieves-tools")).toBe("Thieves tools");
  });
});
