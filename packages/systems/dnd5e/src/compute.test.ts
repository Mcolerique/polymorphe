import { describe, expect, it } from "vitest";
import { createContentPack } from "@polymorphe/core";
import { characterSchema, createCharacter, type Dnd5eCharacter } from "./character.ts";
import { compute } from "./compute.ts";
import { contentEntrySchema, type Dnd5eContentInput } from "./content.ts";
import { fun, funContent } from "./fixtures/fun.ts";
import { maxSpellLevel, spellsToLearn } from "./progression.ts";
import { SKILLS } from "./rules.ts";

/** Recalcule la fiche de Fun après une modification du personnage. */
function computeFun(change: (character: Dnd5eCharacter) => void = () => {}) {
  // Le schéma renvoie une copie : le personnage de référence reste intact.
  const character = characterSchema.parse(fun);
  change(character);
  return compute(character, funContent);
}

describe("fiche de Fun (Barde 5 / Ensorceleur 1)", () => {
  const sheet = computeFun();

  it("ne signale aucun problème de contenu", () => {
    expect(sheet.warnings).toEqual([]);
  });

  it("calcule les niveaux et le bonus de maîtrise", () => {
    expect(sheet.level).toBe(6);
    expect(sheet.classLevels).toEqual({ "class:bard": 5, "class:sorcerer": 1 });
    expect(sheet.proficiencyBonus).toBe(3);
  });

  it("calcule les caractéristiques avec la race et le niveau 4", () => {
    const scores = Object.fromEntries(
      Object.entries(sheet.abilities).map(([ability, value]) => [ability, value.score.total]),
    );
    expect(scores).toEqual({ str: 10, dex: 14, con: 14, int: 12, wis: 8, cha: 18 });
    const modifiers = Object.fromEntries(
      Object.entries(sheet.abilities).map(([ability, value]) => [ability, value.modifier]),
    );
    expect(modifiers).toEqual({ str: 0, dex: 2, con: 2, int: 1, wis: -1, cha: 4 });
  });

  it("détaille le calcul du Charisme", () => {
    expect(sheet.abilities.cha.score.parts).toEqual([
      { source: "base", value: 14 },
      { source: "race:changeling#ability-scores", value: 2 },
      { source: "class:bard#ability-score-improvement-4", value: 1 },
      { source: "class:bard#ability-score-improvement-4", value: 1 },
    ]);
  });

  it("donne les sauvegardes de la première classe seulement", () => {
    const bonuses = Object.fromEntries(
      Object.entries(sheet.saves).map(([ability, save]) => [ability, save.bonus.total]),
    );
    expect(bonuses).toEqual({ str: 0, dex: 5, con: 2, int: 1, wis: -1, cha: 7 });
    // L'ensorceleur pris en multiclassage ne donne pas la sauvegarde de Constitution.
    expect(sheet.saves.con.proficient).toBe(false);
  });

  it("calcule les 18 compétences comme sur la fiche", () => {
    const bonuses = Object.fromEntries(
      SKILLS.map((skill) => [skill, sheet.skills[skill].bonus.total]),
    );
    expect(bonuses).toEqual({
      acrobatics: 5,
      "animal-handling": 0,
      arcana: 2,
      athletics: 1,
      deception: 5,
      history: 2,
      insight: 2,
      intimidation: 5,
      investigation: 2,
      medicine: 0,
      nature: 2,
      perception: 0,
      performance: 10,
      persuasion: 10,
      religion: 2,
      "sleight-of-hand": 3,
      stealth: 3,
      survival: 0,
    });
  });

  it("détaille l'expertise et Touche-à-tout", () => {
    expect(sheet.skills.persuasion.bonus.parts).toEqual([
      { source: "ability:cha", value: 4 },
      { source: "proficiency:expertise", value: 6 },
    ]);
    expect(sheet.skills.perception.proficiency).toBe("half");
    expect(sheet.passivePerception.total).toBe(10);
  });

  it("calcule la défense, la vitesse et l'initiative", () => {
    expect(sheet.ac.total).toBe(13);
    expect(sheet.ac.parts).toEqual([
      { source: "item:leather-armor", value: 11 },
      { source: "ability:dex", value: 2 },
    ]);
    expect(sheet.speed.total).toBe(30);
    expect(sheet.initiative.total).toBe(3);
  });

  it("calcule les points de vie et les dés de vie des deux classes", () => {
    expect(sheet.hpMax.total).toBe(40);
    expect(sheet.hitDice).toEqual({ d8: 5, d6: 1 });
  });

  it("cumule les niveaux de lanceur pour les emplacements de sorts", () => {
    expect(sheet.spellcasting.casterLevel).toBe(6);
    expect(sheet.spellcasting.slots).toEqual({ 1: 4, 2: 3, 3: 3 });
    expect(
      sheet.spellcasting.classes.map((caster) => [caster.dc.total, caster.attack.total]),
    ).toEqual([
      [15, 7],
      [15, 7],
    ]);
  });

  it("calcule l'attaque au fouet", () => {
    expect(sheet.attacks).toHaveLength(1);
    const whip = sheet.attacks[0]!;
    expect(whip.ability).toBe("dex");
    expect(whip.proficient).toBe(true);
    expect(whip.attack.total).toBe(5);
    // La fiche d'origine indiquait 1d4+3 : la Dextérité ne donne que +2.
    expect(whip.damage).toMatchObject({ dice: "1d4", type: "slashing" });
    expect(whip.damage!.bonus.total).toBe(2);
  });

  it("calcule l'inspiration bardique, rechargée au repos court depuis le niveau 5", () => {
    expect(sheet.resources).toHaveLength(1);
    expect(sheet.resources[0]).toMatchObject({ id: "bardic-inspiration", recharge: "short_rest" });
    expect(sheet.resources[0]!.max.total).toBe(4);
  });

  it("liste les maîtrises et les langues", () => {
    expect(sheet.proficiencies).toEqual({
      weapons: ["hand-crossbow", "longsword", "rapier", "shortsword", "simple", "whip"],
      armor: ["light"],
      tools: ["disguise-kit", "drum", "flute", "lute", "lyre"],
    });
    expect(
      sheet.grants.filter((grant) => grant.kind === "language").map((grant) => grant.value),
    ).toEqual(["common", "orc"]);
  });

  it("liste tous les choix avec l'endroit où leurs réponses sont stockées", () => {
    const expertise = sheet.choices.find((offered) => offered.source === "class:bard#expertise");
    // L'expertise est une aptitude de barde 3 : ses réponses sont sur le troisième niveau pris.
    expect(expertise).toMatchObject({
      owner: { kind: "level", index: 2 },
      values: ["performance", "persuasion"],
    });
    expect(sheet.choices.filter((offered) => offered.owner.kind === "race")).toHaveLength(3);
  });

  it("signale les choix restés sans réponse", () => {
    expect(sheet.pendingChoices).toEqual([
      { source: "race:changeling#languages", choiceId: "languages", expected: 2, chosen: 1 },
      { source: "class:bard#starting-proficiencies", choiceId: "skills", expected: 3, chosen: 0 },
    ]);
  });
});

describe("réaction aux modifications", () => {
  it("répercute une hausse de caractéristique sur tout ce qui en dépend", () => {
    const sheet = computeFun((character) => {
      character.abilities.dex = 15; // 16 avec le bonus racial : modificateur +3
    });
    expect(sheet.abilities.dex.modifier).toBe(3);
    expect(sheet.skills.acrobatics.bonus.total).toBe(6);
    expect(sheet.saves.dex.bonus.total).toBe(6);
    expect(sheet.ac.total).toBe(14);
    expect(sheet.initiative.total).toBe(4);
    expect(sheet.attacks[0]!.attack.total).toBe(6);
  });

  it("retire l'armure : la CA retombe à 10 + Dextérité", () => {
    const sheet = computeFun((character) => {
      character.inventory = character.inventory.filter((item) => item.instanceId !== "armor");
    });
    expect(sheet.ac.total).toBe(12);
  });

  it("ajoute un bouclier équipé", () => {
    const sheet = computeFun((character) => {
      character.inventory.push({
        instanceId: "shield",
        ref: { id: "item:shield", revision: 1 },
        quantity: 1,
        equipped: true,
        attuned: false,
      });
    });
    expect(sheet.ac.total).toBe(15);
  });

  it("n'applique un objet à harmoniser qu'une fois harmonisé", () => {
    const withRing = (attuned: boolean) =>
      computeFun((character) => {
        character.inventory.push({
          instanceId: "ring",
          ref: { id: "item:ring-of-protection", revision: 1 },
          quantity: 1,
          equipped: true,
          attuned,
        });
      });
    expect(withRing(false).ac.total).toBe(13);
    expect(withRing(true).ac.total).toBe(14);
    expect(withRing(true).saves.cha.bonus.total).toBe(8);
  });

  it("perd la maîtrise du fouet sans l'effet ajouté à la main", () => {
    const sheet = computeFun((character) => {
      character.customEffects = [];
    });
    expect(sheet.attacks[0]!.proficient).toBe(false);
    expect(sheet.attacks[0]!.attack.total).toBe(2);
  });

  it("applique une valeur forcée en gardant le détail du calcul", () => {
    const sheet = computeFun((character) => {
      character.overrides.push({ target: "ac", value: 17 });
    });
    expect(sheet.ac).toMatchObject({ total: 17, overridden: true });
    expect(sheet.ac.parts).toHaveLength(2);
  });

  it("répercute une caractéristique forcée sur les valeurs qui en dépendent", () => {
    const sheet = computeFun((character) => {
      character.overrides.push({ target: "ability:wis", value: 12 });
    });
    expect(sheet.abilities.wis.modifier).toBe(1);
    expect(sheet.skills.insight.bonus.total).toBe(4);
  });
});

describe("robustesse", () => {
  it("calcule un personnage vierge", () => {
    const sheet = compute(createCharacter(), funContent);
    expect(sheet.level).toBe(0);
    expect(sheet.ac.total).toBe(10);
    expect(sheet.hpMax.total).toBe(0);
    expect(sheet.spellcasting.slots).toEqual({});
    expect(sheet.warnings).toEqual([]);
  });

  it("signale une référence introuvable sans interrompre le calcul", () => {
    const sheet = computeFun((character) => {
      character.inventory[0]!.ref = { id: "item:unknown", revision: 1 };
    });
    expect(sheet.warnings).toEqual([{ code: "missing-content", detail: "item:unknown@1" }]);
    expect(sheet.attacks).toEqual([]);
    expect(sheet.ac.total).toBe(13);
  });

  it("signale une cible inconnue et une variable inconnue", () => {
    const sheet = computeFun((character) => {
      character.customEffects.push(
        { label: "test", effect: { type: "bonus", target: "luck", value: "1" } },
        { label: "test", effect: { type: "bonus", target: "ac", value: "mod.luck" } },
      );
    });
    expect(sheet.warnings.map((warning) => warning.code).sort()).toEqual([
      "bad-formula",
      "unknown-target",
    ]);
    expect(sheet.ac.total).toBe(13);
  });
});

describe("règles hors de la fiche de Fun", () => {
  /** Contenu minimal : un barbare, un paladin et un occultiste. */
  const entries: Dnd5eContentInput[] = [
    {
      type: "class",
      id: "class:barbarian",
      revision: 1,
      name: { en: "Barbarian" },
      data: {
        hitDie: 12,
        features: [
          {
            id: "unarmored-defense",
            name: { en: "Unarmored Defense" },
            effects: [
              { type: "base", target: "ac", value: "10 + mod.dex + mod.con", when: "no_armor" },
            ],
          },
        ],
      },
    },
    {
      type: "class",
      id: "class:paladin",
      revision: 1,
      name: { en: "Paladin" },
      data: { hitDie: 10, spellcasting: { ability: "cha", progression: "half" } },
    },
    {
      type: "class",
      id: "class:warlock",
      revision: 1,
      name: { en: "Warlock" },
      data: { hitDie: 8, spellcasting: { ability: "cha", progression: "pact" } },
    },
    {
      type: "class",
      id: "class:wizard",
      revision: 1,
      name: { en: "Wizard" },
      data: { hitDie: 6, spellcasting: { ability: "int", progression: "full" } },
    },
    {
      type: "item",
      id: "item:chain-mail",
      revision: 1,
      name: { en: "Chain Mail" },
      data: { kind: "armor", category: "heavy", ac: 16, dexCap: 0 },
    },
  ];
  const pack = createContentPack(entries.map((entry) => contentEntrySchema.parse(entry)));

  /** Un personnage avec le nombre de niveaux demandé dans chaque classe. */
  const withLevels = (levels: Record<string, number>): Dnd5eCharacter => {
    const character = createCharacter();
    character.abilities = { str: 16, dex: 14, con: 16, int: 10, wis: 10, cha: 10 };
    for (const [classId, count] of Object.entries(levels)) {
      for (let index = 0; index < count; index++) {
        character.levels.push({
          class: { id: classId, revision: 1 },
          hp: { mode: "average", value: 6 },
          choices: {},
        });
      }
    }
    return character;
  };
  const chainMail = {
    instanceId: "armor",
    ref: { id: "item:chain-mail", revision: 1 },
    quantity: 1,
    equipped: true,
    attuned: false,
  };

  it("applique la défense sans armure du barbare", () => {
    expect(compute(withLevels({ "class:barbarian": 1 }), pack).ac.total).toBe(15);
  });

  it("ignore la défense sans armure quand une armure est portée", () => {
    const character = withLevels({ "class:barbarian": 1 });
    character.inventory.push(chainMail);
    // Armure lourde : la Dextérité ne s'ajoute pas.
    expect(compute(character, pack).ac.total).toBe(16);
  });

  it("arrondit au supérieur le niveau de lanceur d'un demi-lanceur seul", () => {
    expect(compute(withLevels({ "class:paladin": 1 }), pack).spellcasting.slots).toEqual({});
    expect(compute(withLevels({ "class:paladin": 3 }), pack).spellcasting.slots).toEqual({ 1: 3 });
    expect(compute(withLevels({ "class:paladin": 5 }), pack).spellcasting.slots).toEqual({
      1: 4,
      2: 2,
    });
  });

  it("arrondit à l'inférieur en multiclassage", () => {
    const sheet = compute(withLevels({ "class:paladin": 3, "class:wizard": 1 }), pack);
    expect(sheet.spellcasting.casterLevel).toBe(2);
    expect(sheet.spellcasting.slots).toEqual({ 1: 3 });
  });

  it("compte la magie de pacte à part", () => {
    const sheet = compute(withLevels({ "class:warlock": 5, "class:wizard": 2 }), pack);
    expect(sheet.spellcasting.slots).toEqual({ 1: 3 });
    expect(sheet.spellcasting.pact).toEqual({ count: 2, slotLevel: 3 });
  });

  it("fait progresser le bonus de maîtrise avec le niveau", () => {
    const bonusAt = (level: number) =>
      compute(withLevels({ "class:wizard": level }), pack).proficiencyBonus;
    expect([1, 4, 5, 8, 9, 13, 17, 20].map(bonusAt)).toEqual([2, 2, 3, 3, 4, 5, 6, 6]);
  });
});

describe("sorts à apprendre", () => {
  it("donne le plus haut niveau de sort d'une classe seule", () => {
    expect(maxSpellLevel("full", 1)).toBe(1);
    expect(maxSpellLevel("full", 5)).toBe(3);
    expect(maxSpellLevel("full", 17)).toBe(9);
    expect(maxSpellLevel("half", 1)).toBe(0);
    expect(maxSpellLevel("half", 2)).toBe(1);
    expect(maxSpellLevel("half", 9)).toBe(3);
    expect(maxSpellLevel("third", 3)).toBe(1);
    expect(maxSpellLevel("third", 7)).toBe(2);
    expect(maxSpellLevel("third", 19)).toBe(4);
    expect(maxSpellLevel("pact", 3)).toBe(2);
    expect(maxSpellLevel("pact", 11)).toBe(5);
  });

  it("compte ce qui reste à apprendre d'après les tables de la classe", () => {
    const table = (first: number, step: number) =>
      Array.from({ length: 20 }, (_, index) => first + index * step);
    const spellcasting = {
      ability: "cha" as const,
      progression: "full" as const,
      cantripsKnown: table(2, 0),
      spellsKnown: table(4, 1),
    };
    expect(spellsToLearn(spellcasting, 1, { cantrips: 0, spells: 0 })).toEqual({
      cantrips: 2,
      spells: 4,
      maxLevel: 1,
    });
    expect(spellsToLearn(spellcasting, 3, { cantrips: 2, spells: 5 })).toEqual({
      cantrips: 0,
      spells: 1,
      maxLevel: 2,
    });
    // Sans table (classe qui prépare dans toute sa liste), rien à apprendre.
    expect(
      spellsToLearn({ ability: "wis", progression: "full" }, 1, { cantrips: 9, spells: 0 }),
    ).toEqual({ cantrips: 0, spells: 0, maxLevel: 1 });
  });
});
