import { describe, expect, it } from "vitest";
import { createHistory, record, redo, undo } from "@polymorphe/core";
import { collectRefs, reduce, type Dnd5eAction } from "./actions.ts";
import type { Dnd5eCharacter } from "./character.ts";
import { compute } from "./compute.ts";
import { fun, funContent } from "./fixtures/fun.ts";

/** Applique une suite d'actions à un personnage. */
function apply(character: Dnd5eCharacter, ...actions: Dnd5eAction[]): Dnd5eCharacter {
  return actions.reduce((current, action) => reduce(current, action, funContent), character);
}

describe("principes", () => {
  it("ne modifie jamais le personnage d'origine", () => {
    const before = JSON.stringify(fun);
    const after = apply(fun, { type: "takeDamage", amount: 5 }, { type: "longRest" });
    expect(after).not.toBe(fun);
    expect(JSON.stringify(fun)).toBe(before);
  });

  it("renvoie le même objet quand l'action ne change rien", () => {
    expect(apply(fun, { type: "heal", amount: 10 })).toBe(fun);
    expect(apply(fun, { type: "removeItem", instanceId: "inconnu" })).toBe(fun);
    expect(apply(fun, { type: "restoreSpellSlot", level: 1 })).toBe(fun);
    expect(apply(fun, { type: "setOverride", target: "ac", value: null })).toBe(fun);
  });

  it("partage avec l'ancien état tout ce qui n'a pas changé", () => {
    const after = apply(fun, { type: "takeDamage", amount: 5 });
    expect(after.inventory).toBe(fun.inventory);
    expect(after.levels).toBe(fun.levels);
  });
});

describe("points de vie", () => {
  it("fait absorber les dégâts par les PV temporaires d'abord", () => {
    const after = apply(fun, { type: "setTempHp", amount: 5 }, { type: "takeDamage", amount: 8 });
    expect(after.state.hp).toEqual({ current: 37, temp: 0 });
  });

  it("ne descend pas sous 0 et ne soigne pas au-delà du maximum", () => {
    const down = apply(fun, { type: "takeDamage", amount: 999 });
    expect(down.state.hp.current).toBe(0);
    expect(apply(down, { type: "heal", amount: 999 }).state.hp.current).toBe(40);
  });

  it("efface les jets contre la mort quand on est soigné depuis 0 PV", () => {
    const after = apply(
      fun,
      { type: "takeDamage", amount: 40 },
      { type: "setDeathSaves", successes: 1, failures: 2 },
      { type: "heal", amount: 1 },
    );
    expect(after.state.hp.current).toBe(1);
    expect(after.state.deathSaves).toEqual({ successes: 0, failures: 0 });
  });
});

describe("PV fixés à la main", () => {
  it("ne dépassent pas le maximum, mais peuvent descendre sous 0", () => {
    expect(apply(fun, { type: "setHp", value: 12 }).state.hp.current).toBe(12);
    expect(apply(fun, { type: "setHp", value: 999 }).state.hp.current).toBe(40);
    expect(apply(fun, { type: "setHp", value: -3 }).state.hp.current).toBe(-3);
  });

  it("effacent les jets contre la mort en remontant au-dessus de 0", () => {
    const after = apply(
      fun,
      { type: "setHp", value: 0 },
      { type: "setDeathSaves", successes: 2, failures: 1 },
      { type: "setHp", value: 5 },
    );
    expect(after.state.deathSaves).toEqual({ successes: 0, failures: 0 });
  });
});

describe("ressources de partie", () => {
  it("dépense les emplacements de sorts sans dépasser le nombre disponible", () => {
    // Fun a 3 emplacements de niveau 3 : la quatrième dépense est ignorée.
    const spend: Dnd5eAction = { type: "spendSpellSlot", level: 3 };
    const after = apply(fun, spend, spend, spend, spend);
    expect(after.state.spellSlotsUsed).toEqual({ "3": 3 });
    // Pas d'emplacement de niveau 4 à ce niveau de lanceur.
    expect(apply(fun, { type: "spendSpellSlot", level: 4 })).toBe(fun);
  });

  it("dépense et rend l'inspiration bardique dans la limite du maximum", () => {
    const after = apply(fun, { type: "spendResource", id: "bardic-inspiration", amount: 9 });
    expect(after.state.resourcesUsed).toEqual({ "bardic-inspiration": 4 });
    const restored = apply(after, { type: "restoreResource", id: "bardic-inspiration" });
    expect(restored.state.resourcesUsed).toEqual({ "bardic-inspiration": 3 });
  });

  it("ignore une ressource que le personnage n'a pas", () => {
    expect(apply(fun, { type: "spendResource", id: "ki" })).toBe(fun);
  });

  it("recharge l'inspiration bardique au repos court, pas les emplacements de sorts", () => {
    const after = apply(
      fun,
      { type: "spendResource", id: "bardic-inspiration", amount: 2 },
      { type: "spendSpellSlot", level: 1 },
      { type: "shortRest" },
    );
    expect(after.state.resourcesUsed).toEqual({});
    expect(after.state.spellSlotsUsed).toEqual({ "1": 1 });
  });

  it("remet tout à neuf au repos long, et rend la moitié des dés de vie", () => {
    const spendD8: Dnd5eAction = { type: "spendHitDie", die: "d8" };
    const after = apply(
      fun,
      { type: "takeDamage", amount: 25 },
      { type: "setTempHp", amount: 4 },
      { type: "spendSpellSlot", level: 2 },
      { type: "spendResource", id: "bardic-inspiration" },
      spendD8,
      spendD8,
      spendD8,
      spendD8,
      { type: "spendHitDie", die: "d6" },
      { type: "longRest" },
    );
    expect(after.state.hp).toEqual({ current: 40, temp: 0 });
    expect(after.state.spellSlotsUsed).toEqual({});
    expect(after.state.resourcesUsed).toEqual({});
    // Niveau 6 : 3 dés rendus, les d8 avant le d6. Il reste 1d8 et 1d6 dépensés.
    expect(after.state.hitDiceUsed).toEqual({ d8: 1, d6: 1 });
  });

  it("ne dépense pas plus de dés de vie que le personnage n'en a", () => {
    const spendD6: Dnd5eAction = { type: "spendHitDie", die: "d6" };
    expect(apply(fun, spendD6, spendD6).state.hitDiceUsed).toEqual({ d6: 1 });
    expect(apply(fun, { type: "spendHitDie", die: "d12" })).toBe(fun);
  });
});

describe("construction du personnage", () => {
  it("répercute une caractéristique modifiée sur la fiche", () => {
    const after = apply(fun, { type: "setAbility", ability: "wis", score: 14 });
    expect(compute(after, funContent).skills.insight.bonus.total).toBe(5);
    expect(apply(fun, { type: "setAbility", ability: "wis", score: 99 }).abilities.wis).toBe(30);
  });

  it("enregistre la réponse à un choix resté ouvert", () => {
    const after = apply(fun, {
      type: "setChoice",
      owner: { kind: "level", index: 0 },
      choiceId: "skills",
      values: ["stealth", "perception", "deception"],
    });
    const sheet = compute(after, funContent);
    expect(sheet.skills.stealth.proficiency).toBe("full");
    expect(sheet.pendingChoices.map((choice) => choice.choiceId)).toEqual(["languages"]);
  });

  it("ajoute puis retire un niveau", () => {
    const leveled = apply(fun, {
      type: "addLevel",
      class: { id: "class:bard", revision: 1 },
      hp: { mode: "average", value: 5 },
    });
    const sheet = compute(leveled, funContent);
    expect(sheet.classLevels["class:bard"]).toBe(6);
    expect(sheet.hpMax.total).toBe(47);
    expect(sheet.spellcasting.slots).toEqual({ 1: 4, 2: 3, 3: 3, 4: 1 });
    expect(apply(leveled, { type: "removeLastLevel" }).levels).toHaveLength(6);
  });

  it("plafonne le personnage à 20 niveaux", () => {
    const add: Dnd5eAction = {
      type: "addLevel",
      class: { id: "class:bard", revision: 1 },
      hp: { mode: "average", value: 5 },
    };
    expect(apply(fun, ...Array.from({ length: 30 }, () => add)).levels).toHaveLength(20);
  });

  it("déplace la sous-classe sans la dupliquer", () => {
    const creation = { id: "subclass:college-of-creation", revision: 1 };
    const moved = apply(fun, { type: "setSubclass", levelIndex: 4, ref: creation });
    expect(moved.levels.map((level) => level.subclass?.id)).toEqual([
      undefined,
      undefined,
      undefined,
      undefined,
      creation.id,
      undefined,
    ]);
    const removed = apply(moved, { type: "setSubclass", levelIndex: 4, ref: null });
    expect(removed.levels.every((level) => level.subclass === undefined)).toBe(true);
  });

  it("efface la sous-race et les choix quand la race change", () => {
    const after = apply(fun, { type: "setRace", ref: { id: "race:other", revision: 1 } });
    expect(after.race).toEqual({ ref: { id: "race:other", revision: 1 }, choices: {} });
    expect(after.subrace).toBeNull();
  });
});

describe("inventaire", () => {
  it("ajoute, équipe et retire un objet", () => {
    const shield = { id: "item:shield", revision: 1 };
    const added = apply(fun, { type: "addItem", instanceId: "shield-1", ref: shield });
    expect(compute(added, funContent).ac.total).toBe(13);

    const equipped = apply(added, {
      type: "updateItem",
      instanceId: "shield-1",
      changes: { equipped: true },
    });
    expect(compute(equipped, funContent).ac.total).toBe(15);

    const removed = apply(equipped, { type: "removeItem", instanceId: "shield-1" });
    expect(removed.inventory).toEqual(fun.inventory);
  });

  it("refuse deux objets avec le même identifiant d'exemplaire", () => {
    expect(
      apply(fun, { type: "addItem", instanceId: "whip", ref: { id: "item:whip", revision: 1 } }),
    ).toBe(fun);
  });

  it("sort les objets d'un contenant supprimé", () => {
    const after = apply(
      fun,
      { type: "addItem", instanceId: "bag", ref: { id: "item:shield", revision: 1 } },
      { type: "updateItem", instanceId: "whip", changes: { containerId: "bag" } },
      { type: "removeItem", instanceId: "bag" },
    );
    expect(after.inventory.find((item) => item.instanceId === "whip")?.containerId).toBeUndefined();
  });

  it("garde des quantités et des montants positifs", () => {
    const after = apply(
      fun,
      { type: "updateItem", instanceId: "whip", changes: { quantity: -3 } },
      { type: "setCurrency", unit: "gp", amount: -10 },
    );
    expect(after.inventory[0]?.quantity).toBe(0);
    expect(after.currency.gp).toBe(0);
  });
});

describe("ajustements manuels", () => {
  it("pose, remplace et retire une valeur forcée", () => {
    const forced = apply(
      fun,
      { type: "setOverride", target: "ac", value: 16 },
      { type: "setOverride", target: "ac", value: 18 },
    );
    expect(forced.overrides).toEqual([{ target: "ac", value: 18 }]);
    expect(compute(forced, funContent).ac.total).toBe(18);
    expect(apply(forced, { type: "setOverride", target: "ac", value: null }).overrides).toEqual([]);
  });

  it("ajoute et retire un effet manuel", () => {
    const after = apply(fun, {
      type: "addCustomEffect",
      label: "Bénédiction",
      effect: { type: "bonus", target: "ac", value: "1" },
    });
    expect(compute(after, funContent).ac.total).toBe(14);
    expect(apply(after, { type: "removeCustomEffect", index: 1 }).customEffects).toEqual(
      fun.customEffects,
    );
  });
});

describe("annulation", () => {
  it("annule et rétablit des actions, sans enregistrer celles qui ne changent rien", () => {
    let history = createHistory(fun);
    const act = (action: Dnd5eAction) => {
      history = record(history, reduce(history.present, action, funContent));
    };
    act({ type: "takeDamage", amount: 10 });
    act({ type: "heal", amount: 0 }); // sans effet : pas d'entrée dans l'historique
    act({ type: "spendSpellSlot", level: 1 });
    expect(history.past).toHaveLength(2);

    history = undo(history);
    expect(history.present.state.spellSlotsUsed).toEqual({});
    expect(history.present.state.hp.current).toBe(30);
    history = undo(history);
    expect(history.present).toBe(fun);
    history = redo(history);
    expect(history.present.state.hp.current).toBe(30);
  });
});

describe("références au contenu", () => {
  it("liste toutes les références d'un personnage", () => {
    const refs = collectRefs(fun).map((ref) => `${ref.id}@${ref.revision}`);
    expect(refs).toEqual(
      expect.arrayContaining([
        "race:changeling@1",
        "background:entertainer@1",
        "class:bard@1",
        "subclass:college-of-creation@1",
        "class:sorcerer@1",
        "item:whip@1",
        "item:leather-armor@1",
      ]),
    );
  });

  it("fait passer une entrée à une nouvelle révision partout où elle sert", () => {
    const after = apply(
      fun,
      { type: "updateItem", instanceId: "whip", changes: { quantity: 2 } },
      { type: "updateContentRef", id: "class:bard", revision: 3 },
    );
    expect(
      after.levels
        .filter((level) => level.class.id === "class:bard")
        .map((level) => level.class.revision),
    ).toEqual([3, 3, 3, 3, 3]);
    expect(after.inventory[0]?.ref.revision).toBe(1);
  });

  it("met aussi à jour les réponses qui désignent une entrée", () => {
    const withFeat = apply(fun, {
      type: "setChoice",
      owner: { kind: "level", index: 3 },
      choiceId: "feat",
      values: ["feat:grappler@1"],
    });
    const after = apply(withFeat, { type: "updateContentRef", id: "feat:grappler", revision: 2 });
    expect(after.levels[3]?.choices.feat).toEqual(["feat:grappler@2"]);
    expect(collectRefs(after).some((ref) => ref.id === "feat:grappler" && ref.revision === 2)).toBe(
      true,
    );
  });
});

describe("sorts appris et équipement de départ", () => {
  const bard = { id: "class:bard", revision: 1 };
  const spell = (id: string) => ({
    spellRef: { id, revision: 1 },
    source: { kind: "class" as const, classId: "class:bard" },
    prepared: true,
  });

  it("ajoute à la montée de niveau les sorts appris, sans doublon", () => {
    const withSpell = apply(fun, { type: "addSpell", spell: spell("spell:connu") });
    const after = apply(withSpell, {
      type: "levelUp",
      class: bard,
      hp: { mode: "average", value: 5 },
      choices: {},
      spells: [spell("spell:nouveau"), spell("spell:connu")],
    });
    expect(after.spells.map((known) => known.spellRef.id)).toEqual([
      "spell:connu",
      "spell:nouveau",
    ]);
    expect(after.levels.length).toBe(fun.levels.length + 1);
  });

  it("range l'équipement de départ dans l'inventaire et la bourse", () => {
    const equipment = {
      items: [
        { instanceId: "depart-1", ref: { id: "item:whip", revision: 1 }, quantity: 1 },
        { instanceId: "depart-2", ref: { id: "item:shield", revision: 1 }, quantity: 2 },
      ],
      gold: 15,
    };
    const after = apply(fun, { type: "addStartingEquipment", equipment });
    expect(after.inventory.length).toBe(fun.inventory.length + 2);
    expect(after.inventory.at(-1)).toMatchObject({ instanceId: "depart-2", quantity: 2 });
    expect(after.currency.gp).toBe(fun.currency.gp + 15);
    // Rejouer la même action n'ajoute pas les exemplaires une seconde fois.
    expect(
      apply(after, { type: "addStartingEquipment", equipment: { ...equipment, gold: 0 } }),
    ).toBe(after);
  });

  it("change la provenance d'un sort", () => {
    const withSpell = apply(fun, { type: "addSpell", spell: spell("spell:nouveau") });
    const index = withSpell.spells.length - 1;
    const after = apply(withSpell, {
      type: "setSpellSource",
      index,
      source: { kind: "other", label: "Bénédiction" },
    });
    expect(after.spells[index]?.source).toEqual({ kind: "other", label: "Bénédiction" });
  });
});

describe("notes d'inventaire", () => {
  it("garde le texte libre des possessions", () => {
    const after = apply(fun, { type: "setInventoryNotes", value: "Une lettre de ma sœur" });
    expect(after.inventoryNotes).toBe("Une lettre de ma sœur");
  });
});
