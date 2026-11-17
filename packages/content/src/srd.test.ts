import { describe, expect, it } from "vitest";
import { slugOf } from "@polymorphe/core";
import {
  ABILITIES,
  compareSheets,
  compute,
  createCharacter,
  entryAnswer,
  meetsPrerequisites,
  reduce,
  SKILLS,
  type Dnd5eCharacter,
  type Dnd5eContentEntry,
  type Feature,
} from "@polymorphe/dnd5e";
import { SRD_EFFECTS } from "../scripts/srd-effects.ts";
import { loadDnd5eSrd, loadDnd5eSrdPack } from "./index.ts";

const entries = loadDnd5eSrd();
const pack = loadDnd5eSrdPack();
const ids = new Set(entries.map((entry) => entry.id));

/** Toutes les capacités du contenu, quel que soit le type d'entrée qui les porte. */
function allFeatures(): Feature[] {
  return entries.flatMap((entry) => ("features" in entry.data ? entry.data.features : []));
}

/** Toutes les cibles de maîtrise citées par le contenu, effets fixes et options de choix. */
function proficiencyTargets(): string[] {
  return allFeatures().flatMap((feature) => [
    ...feature.effects.flatMap((effect) => (effect.type === "proficiency" ? [effect.target] : [])),
    ...feature.choices.flatMap((choice) =>
      choice.effects.some((effect) => effect.type === "proficiency" && effect.target === "$choice")
        ? (choice.options ?? [])
        : [],
    ),
  ]);
}

describe("contenu du SRD", () => {
  it("contient tout le SRD utile aux personnages", () => {
    const counts: Record<string, number> = {};
    for (const entry of entries) counts[entry.type] = (counts[entry.type] ?? 0) + 1;
    expect(counts).toEqual({
      race: 9,
      subrace: 4,
      background: 1,
      class: 12,
      subclass: 12,
      feat: 1,
      spell: 319,
      item: 599,
    });
  });

  it("n'a aucun identifiant en double", () => {
    expect(ids.size).toBe(entries.length);
  });

  it("préfixe chaque identifiant par son type", () => {
    expect(entries.filter((entry) => !entry.id.startsWith(`${entry.type}:`))).toEqual([]);
  });

  it("rattache sous-races, sous-classes et sorts à des entrées existantes", () => {
    const missing: string[] = [];
    for (const entry of entries) {
      if (entry.type === "subrace" && !ids.has(entry.data.raceId)) missing.push(entry.id);
      if (entry.type === "subclass" && !ids.has(entry.data.classId)) missing.push(entry.id);
      if (entry.type === "spell") {
        missing.push(...entry.data.classes.filter((classId) => !ids.has(classId)));
      }
    }
    expect(missing).toEqual([]);
  });

  it("ne cite que des compétences, sauvegardes, armes et armures qui existent", () => {
    const categories = new Set(["simple", "martial", "light", "medium", "heavy", "shield"]);
    const unknown = proficiencyTargets().filter((target) => {
      const [family, name = ""] = target.split(":");
      if (family === "skill") return !(SKILLS as string[]).includes(name);
      if (family === "save") return !(ABILITIES as readonly string[]).includes(name);
      if (family === "weapon" || family === "armor") {
        return !categories.has(name) && !ids.has(`item:${name}`);
      }
      return family !== "tool";
    });
    expect(unknown).toEqual([]);
  });

  it("applique tous les effets écrits à la main à une capacité existante", () => {
    // Les effets peuvent viser une capacité ou une option de choix (style de combat).
    const featureIds = new Set(
      allFeatures().flatMap((feature) => [
        feature.id,
        ...feature.choices.flatMap((choice) => (choice.features ?? []).map((option) => option.id)),
      ]),
    );
    expect(Object.keys(SRD_EFFECTS).filter((id) => !featureIds.has(id))).toEqual([]);
  });

  it("donne un nom français à l'essentiel du contenu traduit", () => {
    const translated = (type: Dnd5eContentEntry["type"]) =>
      entries.filter((entry) => entry.type === type && entry.name.fr).length;
    expect(translated("spell")).toBeGreaterThan(300);
    expect(translated("race")).toBeGreaterThanOrEqual(8);
  });
});

/** Référence vers une entrée du SRD, en vérifiant qu'elle existe. */
function ref(id: string) {
  if (!ids.has(id)) throw new Error(`Entrée absente du SRD : ${id}`);
  return { id, revision: 1 };
}

/** Construit un personnage du SRD : race, classe et nombre de niveaux. */
function build(options: {
  race: string;
  subrace?: string;
  classId: string;
  subclass?: string;
  levels: number;
  hitDie: number;
  abilities: Dnd5eCharacter["abilities"];
  equipped?: string[];
}): Dnd5eCharacter {
  const character = createCharacter();
  character.abilities = options.abilities;
  character.race = { ref: ref(options.race), choices: {} };
  if (options.subrace) character.subrace = { ref: ref(options.subrace), choices: {} };
  for (let level = 1; level <= options.levels; level++) {
    character.levels.push({
      class: ref(options.classId),
      // Dé de vie maximal au niveau 1, moyenne ensuite.
      hp: { mode: "average", value: level === 1 ? options.hitDie : options.hitDie / 2 + 1 },
      choices: {},
      ...(options.subclass && level === 1 ? { subclass: ref(options.subclass) } : {}),
    });
  }
  character.inventory = (options.equipped ?? []).map((id) => ({
    instanceId: slugOf(id),
    ref: ref(id),
    quantity: 1,
    equipped: true,
    attuned: false,
  }));
  return character;
}

describe("personnages construits avec le SRD", () => {
  it("calcule un nain des collines barbare de niveau 3", () => {
    const sheet = compute(
      build({
        race: "race:dwarf",
        subrace: "subrace:hill-dwarf",
        classId: "class:barbarian",
        levels: 3,
        hitDie: 12,
        abilities: { str: 15, dex: 14, con: 14, int: 8, wis: 10, cha: 10 },
        equipped: ["item:greataxe"],
      }),
      pack,
    );
    expect(sheet.warnings).toEqual([]);
    // Nain : Constitution +2. Nain des collines : Sagesse +1.
    expect(sheet.abilities.con.score.total).toBe(16);
    expect(sheet.abilities.wis.score.total).toBe(11);
    // 12 + 7 + 7 de dés de vie, +3 de Constitution et +1 de Ténacité naine par niveau.
    expect(sheet.hpMax.total).toBe(38);
    // Défense sans armure : 10 + Dextérité + Constitution.
    expect(sheet.ac.total).toBe(15);
    expect(sheet.speed.total).toBe(25);
    expect(sheet.saves.str.bonus.total).toBe(4);
    expect(sheet.saves.con.bonus.total).toBe(5);
    expect(sheet.resources).toEqual([
      expect.objectContaining({ id: "rage", max: expect.objectContaining({ total: 3 }) }),
    ]);
    expect(sheet.attacks[0]).toMatchObject({
      proficient: true,
      attack: { total: 4 },
      damage: { dice: "1d12", bonus: { total: 2 }, type: "slashing" },
    });
    expect(sheet.grants).toContainEqual({
      kind: "resistance",
      value: "poison",
      source: "race:dwarf#dwarven-resilience",
    });
    // Les compétences et l'outil de départ restent à choisir.
    expect(sheet.pendingChoices.map((choice) => choice.source)).toEqual([
      "race:dwarf#tool-proficiency",
      "class:barbarian#starting-proficiencies",
    ]);
  });

  it("calcule un moine humain de niveau 6, avec puis sans bouclier", () => {
    const options = {
      race: "race:human",
      classId: "class:monk",
      levels: 6,
      hitDie: 8,
      // L'humain gagne +1 partout : Dextérité et Sagesse passent à 16.
      abilities: { str: 10, dex: 15, con: 12, int: 10, wis: 15, cha: 10 },
    };
    const unarmored = compute(build(options), pack);
    expect(unarmored.warnings).toEqual([]);
    expect(unarmored.ac.total).toBe(16);
    expect(unarmored.speed.total).toBe(45);
    expect(unarmored.resources.find((resource) => resource.id === "ki")?.max.total).toBe(6);

    // Un bouclier annule la défense et le déplacement sans armure.
    const shielded = compute(build({ ...options, equipped: ["item:shield"] }), pack);
    expect(shielded.ac.total).toBe(15);
    expect(shielded.speed.total).toBe(30);
  });

  it("calcule un ensorceleur draconique de niveau 3", () => {
    const sheet = compute(
      build({
        race: "race:dragonborn",
        classId: "class:sorcerer",
        subclass: "subclass:draconic",
        levels: 3,
        hitDie: 6,
        abilities: { str: 8, dex: 14, con: 14, int: 10, wis: 10, cha: 15 },
      }),
      pack,
    );
    expect(sheet.warnings).toEqual([]);
    // Résistance draconique : CA 13 + Dextérité, et +1 PV par niveau d'ensorceleur.
    expect(sheet.ac.total).toBe(15);
    expect(sheet.hpMax.total).toBe(6 + 4 + 4 + 2 * 3 + 3);
    expect(sheet.spellcasting.slots).toEqual({ 1: 4, 2: 2 });
    // Drakéide : Charisme +1, donc 16 et un DD de 8 + 2 + 3.
    expect(sheet.spellcasting.classes[0]?.dc.total).toBe(13);
    expect(sheet.resources.find((resource) => resource.id === "sorcery-points")?.max.total).toBe(3);
  });

  it("calcule un paladin demi-orc de niveau 5 en cotte de mailles", () => {
    const sheet = compute(
      build({
        race: "race:half-orc",
        classId: "class:paladin",
        levels: 5,
        hitDie: 10,
        abilities: { str: 15, dex: 10, con: 13, int: 8, wis: 10, cha: 14 },
        equipped: ["item:chain-mail", "item:shield", "item:longsword"],
      }),
      pack,
    );
    expect(sheet.warnings).toEqual([]);
    expect(sheet.ac.total).toBe(18);
    expect(sheet.spellcasting.slots).toEqual({ 1: 4, 2: 2 });
    // L'imposition des mains est une réserve de points, pas des utilisations à l'unité.
    expect(sheet.resources.find((resource) => resource.id === "lay-on-hands")).toMatchObject({
      max: { total: 25 },
      pool: true,
    });
    expect(sheet.resources.find((resource) => resource.id === "divine-sense")?.pool).toBe(false);
    // Demi-orc : Force +2, donc 17 (+3), plus la maîtrise de +3.
    expect(sheet.attacks[0]?.attack.total).toBe(6);
    expect(sheet.skills.intimidation.proficiency).toBe("full");
  });
});

describe("options à effets, dons et montée de niveau", () => {
  /** Guerrier humain de niveau donné, en cotte de mailles. */
  const fighter = (levels: number): Dnd5eCharacter =>
    build({
      race: "race:human",
      classId: "class:fighter",
      levels,
      hitDie: 10,
      abilities: { str: 15, dex: 12, con: 14, int: 10, wis: 10, cha: 8 },
      equipped: ["item:chain-mail"],
    });

  it("applique le style de combat Défense, seulement en armure", () => {
    const character = fighter(1);
    character.levels[0]!.choices = { option: ["fighter-fighting-style-defense"] };
    const armored = compute(character, pack);
    expect(armored.ac.total).toBe(17);
    expect(armored.features.map((feature) => feature.id)).toContain(
      "class:fighter#fighter-fighting-style/fighter-fighting-style-defense",
    );
    character.inventory = [];
    expect(compute(character, pack).ac.total).toBe(11);
  });

  it("donne au drakéide la résistance de son ascendance", () => {
    const character = build({
      race: "race:dragonborn",
      classId: "class:fighter",
      levels: 1,
      hitDie: 10,
      abilities: { str: 15, dex: 12, con: 14, int: 10, wis: 10, cha: 8 },
    });
    character.race!.choices = { option: ["draconic-ancestry-red"] };
    const sheet = compute(character, pack);
    expect(sheet.grants).toContainEqual(
      expect.objectContaining({ kind: "resistance", value: "fire" }),
    );
  });

  it("accepte un don à la place de l'amélioration de caractéristiques", () => {
    const character = fighter(4);
    const before = compute(character, pack);
    // Le groupe d'alternatives n'est signalé qu'une fois.
    expect(
      before.pendingChoices.filter((choice) => choice.source.includes("ability-score-improvement")),
    ).toHaveLength(1);

    character.levels[3]!.choices = { feat: [entryAnswer({ id: "feat:grappler", revision: 1 })] };
    const after = compute(character, pack);
    expect(after.features.map((feature) => feature.id)).toContain("feat:grappler");
    expect(
      after.pendingChoices.filter((choice) => choice.source.includes("ability-score-improvement")),
    ).toEqual([]);
    expect(after.abilities.str.score.total).toBe(16);
  });

  it("monte de niveau en une action et décrit ce qui change", () => {
    const character = build({
      race: "race:human",
      classId: "class:wizard",
      levels: 2,
      hitDie: 6,
      abilities: { str: 8, dex: 14, con: 13, int: 15, wis: 12, cha: 10 },
    });
    character.state.hp.current = 10;
    const before = compute(character, pack);
    const leveled = reduce(
      character,
      {
        type: "levelUp",
        class: { id: "class:wizard", revision: 1 },
        hp: { mode: "rolled", value: 3 },
        choices: {},
      },
      pack,
    );
    const after = compute(leveled, pack);
    // 3 au dé + 2 de Constitution : les PV actuels suivent le maximum.
    expect(after.hpMax.total - before.hpMax.total).toBe(5);
    expect(leveled.state.hp.current).toBe(15);

    const changes = compareSheets(before, after);
    expect(changes.level).toEqual({ before: 2, after: 3 });
    expect(changes.slots).toEqual([
      { level: 1, before: 3, after: 4 },
      { level: 2, before: 0, after: 2 },
    ]);
    expect(changes.proficiencyBonus).toBeUndefined();
  });

  it("vérifie les prérequis de multiclassage", () => {
    const classes = new Map(
      entries.flatMap((entry) => (entry.type === "class" ? [[entry.id, entry]] : [])),
    );
    const fighterPrerequisites = classes.get("class:fighter")!.data.multiclassPrerequisites;
    const monkPrerequisites = classes.get("class:monk")!.data.multiclassPrerequisites;
    const scores = { str: 8, dex: 13, con: 10, int: 10, wis: 12, cha: 10 };
    // Guerrier : Force ou Dextérité 13. Moine : Dextérité et Sagesse 13.
    expect(meetsPrerequisites(fighterPrerequisites, scores)).toBe(true);
    expect(meetsPrerequisites(monkPrerequisites, scores)).toBe(false);
    expect(classes.get("class:wizard")!.data.subclassLevel).toBe(2);
  });
});
