import { describe, expect, it } from "vitest";
import { createContentPack } from "@polymorphe/core";
import {
  contentEntrySchema,
  dnd5e,
  type Dnd5eContentInput,
  type OfferedChoice,
} from "@polymorphe/dnd5e";
import {
  isProficiencyChoice,
  missingSpells,
  pointsSpent,
  unansweredCount,
  withLevels,
} from "./rules.ts";

/** Ce que tout sort doit décrire, hors niveau et nom. */
const spellData = {
  school: "enchantment",
  castingTime: { en: "1 action" },
  range: { en: "60 feet" },
  duration: { en: "Instantaneous" },
  components: ["V" as const],
  classes: ["class:bard"],
  description: { en: "" },
};

/** Contenu minimal : un barde avec ses tables de sorts, un guerrier et deux sorts. */
const entries = (
  [
    {
      type: "class",
      id: "class:bard",
      revision: 1,
      name: { en: "Bard" },
      data: {
        hitDie: 8,
        spellcasting: {
          ability: "cha",
          progression: "full",
          cantripsKnown: Array.from({ length: 20 }, () => 2),
          spellsKnown: Array.from({ length: 20 }, (_, index) => 4 + index),
        },
        features: [],
      },
    },
    {
      type: "class",
      id: "class:fighter",
      revision: 1,
      name: { en: "Fighter" },
      data: { hitDie: 10, features: [] },
    },
    {
      type: "spell",
      id: "spell:mockery",
      revision: 1,
      name: { en: "Vicious Mockery" },
      data: { level: 0, ...spellData },
    },
    {
      type: "spell",
      id: "spell:charm",
      revision: 1,
      name: { en: "Charm Person" },
      data: { level: 1, ...spellData },
    },
  ] satisfies Dnd5eContentInput[]
).map((entry) => contentEntrySchema.parse(entry));
const content = createContentPack(entries);
const find = (id: string) => entries.find((entry) => entry.id === id);
const [bard, fighter] = entries;

/** Un choix offert, réduit à ce que les fonctions testées lisent. */
function offered(choice: Partial<OfferedChoice["choice"]>, values: string[] = []): OfferedChoice {
  return {
    source: "race:elf#trait",
    featureName: { en: "Trait" },
    owner: { kind: "race" },
    key: choice.id ?? "choice",
    choice: { id: "choice", count: 1, repeatable: false, effects: [], ...choice },
    values,
  };
}

describe("choix de l'assistant", () => {
  it("range les compétences et les langues dans les maîtrises, pas l'expertise ni les dons", () => {
    const skill = offered({ effects: [{ type: "proficiency", target: "$choice", level: "full" }] });
    const language = offered({ effects: [{ type: "grant", kind: "language", value: "$choice" }] });
    const expertise = offered({
      effects: [{ type: "proficiency", target: "$choice", level: "expertise" }],
    });
    const feat = offered({ entryType: "feat" });
    expect([skill, language, expertise, feat].map(isProficiencyChoice)).toEqual([
      true,
      true,
      false,
      false,
    ]);
  });

  it("compte une seule fois un groupe d'alternatives", () => {
    const abilities = offered({ id: "asi", count: 2, group: "asi" });
    const feat = offered({ id: "feat", group: "asi", entryType: "feat" }, ["feat:alert@1"]);
    expect(unansweredCount([abilities, feat])).toBe(0);
    expect(unansweredCount([abilities, { ...feat, values: [] }])).toBe(1);
    expect(unansweredCount([offered({ id: "langues", count: 2 }, ["elvish"])])).toBe(1);
  });
});

describe("achat de points", () => {
  it("compte les points dépensés, et refuse un score hors de 8 à 15", () => {
    expect(pointsSpent({ str: 15, dex: 14, con: 13, int: 12, wis: 10, cha: 8 })).toBe(27);
    expect(pointsSpent({ str: 8, dex: 8, con: 8, int: 8, wis: 8, cha: 8 })).toBe(0);
    expect(pointsSpent({ str: 16, dex: 8, con: 8, int: 8, wis: 8, cha: 8 })).toBeUndefined();
  });
});

describe("niveaux de départ", () => {
  it("donne les niveaux voulus, en pleine forme, et garde les choix si la classe ne change pas", () => {
    const three = withLevels(dnd5e.create(), bard, 3, content);
    expect(three.levels).toHaveLength(3);
    // 8 au niveau 1, puis 5 par niveau ; Constitution 10.
    expect(three.state.hp.current).toBe(18);
    const answered = {
      ...three,
      levels: three.levels.map((level, index) =>
        index === 0 ? { ...level, choices: { skills: ["skill:arcana"] } } : level,
      ),
    };
    const five = withLevels(answered, bard, 5, content);
    expect(five.levels).toHaveLength(5);
    expect(five.levels[0]?.choices).toEqual({ skills: ["skill:arcana"] });
    expect(withLevels(five, bard, 2, content).levels).toHaveLength(2);
  });

  it("repart de zéro, sans les sorts de classe, quand la classe change", () => {
    const withSpell = {
      ...withLevels(dnd5e.create(), bard, 2, content),
      spells: [
        {
          spellRef: { id: "spell:charm", revision: 1 },
          source: { kind: "class" as const, classId: "class:bard" },
          prepared: true,
        },
      ],
    };
    const changed = withLevels(withSpell, fighter, 2, content);
    expect(changed.levels.every((level) => level.class.id === "class:fighter")).toBe(true);
    expect(changed.spells).toEqual([]);
  });

  it("dit combien de sorts restent à choisir", () => {
    const character = {
      ...withLevels(dnd5e.create(), bard, 1, content),
      spells: [
        {
          spellRef: { id: "spell:mockery", revision: 1 },
          source: { kind: "class" as const, classId: "class:bard" },
          prepared: true,
        },
      ],
    };
    const sheet = dnd5e.compute(character, content);
    const spellcastingOf = (id: string) => {
      const entry = find(id);
      return entry?.type === "class" ? entry.data.spellcasting : undefined;
    };
    expect(missingSpells(character, sheet, find, spellcastingOf)).toEqual([
      { classId: "class:bard", cantrips: 1, spells: 4 },
    ]);
  });
});
