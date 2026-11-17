/**
 * Tests du moteur Avatar Legends, sur du contenu inventé (`fixtures/academy.ts`).
 */
import { describe, expect, it } from "vitest";
import { reduce, type AvatarAction } from "./actions.ts";
import { characterSchema, createCharacter, type AvatarCharacter } from "./character.ts";
import { compute } from "./compute.ts";
import { ACADEMY, ref } from "./fixtures/academy.ts";

/** Applique une suite d'actions à partir d'un personnage vierge. */
function build(...actions: AvatarAction[]): AvatarCharacter {
  return actions.reduce((character, action) => reduce(character, action), createCharacter());
}
const sheetOf = (character: AvatarCharacter) => compute(character, ACADEMY);

/** Un gardien tout juste créé : livret, +1 en Harmonie, deux manœuvres. */
const guardian = build(
  { type: "setPlaybook", ref: ref("playbook:test-guardian") },
  { type: "setStatBoost", stat: "harmony" },
  { type: "addMove", playbook: ref("playbook:test-guardian"), moveId: "steady" },
  { type: "addMove", playbook: ref("playbook:test-guardian"), moveId: "watchful" },
);

describe("personnage vierge", () => {
  it("est valide pour le schéma et signale ce qui reste à faire", () => {
    const character = createCharacter();
    expect(characterSchema.parse(character)).toEqual(character);
    expect(sheetOf(character).creation.problems).toEqual([
      { code: "no-playbook" },
      { code: "no-stat-boost" },
    ]);
  });
});

describe("caractéristiques", () => {
  it("livret + 1 de création", () => {
    const { stats, creation } = sheetOf(guardian);
    expect([
      stats.creativity.total,
      stats.focus.total,
      stats.harmony.total,
      stats.passion.total,
    ]).toEqual([0, 1, 0, 1]);
    expect(creation.problems).toEqual([]);
  });

  it("une manœuvre peut augmenter une caractéristique", () => {
    const character = reduce(guardian, {
      type: "addMove",
      playbook: ref("playbook:test-guardian"),
      moveId: "fervent",
    });
    expect(sheetOf(character).stats.passion.total).toBe(2);
  });

  it("signale une évolution qui dépasse +2", () => {
    const character = build(
      { type: "setPlaybook", ref: ref("playbook:test-guardian") },
      { type: "setStatBoost", stat: "focus" },
      { type: "addAdvancement", kind: "stat", stat: "focus" },
    );
    const sheet = sheetOf(character);
    expect(sheet.stats.focus.total).toBe(3);
    expect(sheet.warnings).toContainEqual({ code: "stat-max", detail: "focus" });
  });

  it("compte les manœuvres de création à part de celles des évolutions", () => {
    const one = build(
      { type: "setPlaybook", ref: ref("playbook:test-guardian") },
      { type: "setStatBoost", stat: "focus" },
      { type: "addMove", playbook: ref("playbook:test-guardian"), moveId: "steady" },
    );
    expect(sheetOf(one).creation.problems).toEqual([{ code: "moves", expected: 2, chosen: 1 }]);
  });
});

describe("équilibre", () => {
  it("les principes valent la position de l'équilibre, de part et d'autre", () => {
    const character = reduce(guardian, { type: "shiftBalance", amount: 2 });
    const [duty, freedom] = sheetOf(character).principles;
    expect(duty).toEqual({ name: { en: "Duty", fr: "Devoir" }, value: 2 });
    expect(freedom.value).toBe(-2);
  });

  it("dépasser une extrémité fait perdre l'équilibre", () => {
    const shifted = build({ type: "shiftBalance", amount: 7 });
    expect(shifted.balance.value).toBe(3);
    expect(sheetOf(shifted).balanceLost).toBe(true);
    expect(sheetOf(reduce(shifted, { type: "regainBalance" })).balanceLost).toBe(false);
  });

  it("centrer et décentrer déplacent d'un cran par rapport au centre", () => {
    // Exemple du livre : centre à +1, indicateur à +2.
    const quartz = build({ type: "setCenter", value: 1 }, { type: "setBalance", value: 2 });
    expect(reduce(quartz, { type: "centerBalance" }).balance.value).toBe(1);
    const edge = reduce(quartz, { type: "decenterBalance" });
    expect(edge.balance.value).toBe(3);
    // Au bout de la jauge, décentrer fait perdre l'équilibre.
    expect(reduce(edge, { type: "decenterBalance" }).state.balanceLost).toBe(true);
    // Au centre, on choisit la direction.
    const centered = build({ type: "decenterBalance", toward: -1 });
    expect(centered.balance.value).toBe(-1);
    expect(build({ type: "decenterBalance" })).toEqual(createCharacter());
  });
});

describe("états et manœuvres de base", () => {
  it("un état donne −2 aux manœuvres qu'il touche", () => {
    const character = reduce(guardian, { type: "setCondition", condition: "angry", active: true });
    const moves = sheetOf(character).basicMoves;
    const guide = moves.find((line) => line.move === "guide_comfort")!;
    expect(guide.bonus?.total).toBe(-2);
    expect(guide.penalizedBy).toEqual(["angry"]);
    expect(moves.find((line) => line.move === "intimidate")?.bonus?.total).toBe(1);
    // Une manœuvre d'équilibre n'a pas de caractéristique, mais garde ses malus.
    const callOut = build({ type: "setCondition", condition: "afraid", active: true });
    expect(sheetOf(callOut).basicMoves.find((line) => line.move === "call_out")).toEqual({
      move: "call_out",
      penalizedBy: ["afraid"],
    });
  });

  it("les approches de combat suivent leur caractéristique", () => {
    const approaches = sheetOf(guardian).approaches;
    expect(approaches.map(({ approach, stats, bonus }) => [approach, stats, bonus.total])).toEqual([
      ["defend_maneuver", ["focus"], 1],
      ["advance_attack", ["passion"], 1],
      // Créativité ou Harmonie au choix : la meilleure est proposée.
      ["evade_observe", ["creativity", "harmony"], 0],
    ]);
    const harmonious = reduce(guardian, { type: "addAdvancement", kind: "stat", stat: "harmony" });
    expect(sheetOf(harmonious).approaches[2]?.bonus.parts).toEqual([
      { source: "stat:harmony", value: 1 },
    ]);
  });

  it("la fatigue reste entre 0 et 5, les statuts tombent ensemble", () => {
    const character = build(
      { type: "setFatigue", value: 9 },
      { type: "setStatus", status: "prepared", active: true },
      { type: "setStatus", status: "stunned", active: true },
    );
    expect(character.state.fatigue).toBe(5);
    expect(reduce(character, { type: "clearStatuses" }).state.statuses).toEqual([]);
  });
});

describe("manœuvres, techniques et livret", () => {
  it("une manœuvre d'un autre livret se garde quand on change de livret", () => {
    const character = build(
      { type: "setPlaybook", ref: ref("playbook:test-guardian") },
      { type: "addMove", playbook: ref("playbook:test-guardian"), moveId: "steady" },
      { type: "addMove", playbook: ref("playbook:test-wanderer"), moveId: "far-sight" },
      { type: "shiftBalance", amount: 2 },
      { type: "setPlaybook", ref: ref("playbook:test-wanderer") },
    );
    expect(character.moves).toEqual([
      { playbook: ref("playbook:test-wanderer"), moveId: "far-sight" },
    ]);
    expect(character.balance.value).toBe(0);
    expect(sheetOf(character).moves[0]).toMatchObject({
      name: { en: "Far sight" },
      ownPlaybook: true,
    });
  });

  it("une technique se prend une fois, puis progresse en maîtrise", () => {
    const character = build(
      { type: "addTechnique", ref: ref("technique:test-stance") },
      { type: "addTechnique", ref: ref("technique:test-stance") },
      { type: "setMastery", index: 0, mastery: "mastered" },
    );
    expect(sheetOf(character).techniques).toEqual([
      {
        index: 0,
        ref: ref("technique:test-stance"),
        name: { en: "Test stance", fr: "Posture d'essai" },
        mastery: "mastered",
        approach: "defend_maneuver",
      },
    ]);
  });

  it("une manœuvre absente de son livret est signalée", () => {
    const character = build({
      type: "addMove",
      playbook: ref("playbook:test-guardian"),
      moveId: "nope",
    });
    expect(sheetOf(character).warnings).toEqual([
      { code: "missing-move", detail: "playbook:test-guardian#nope" },
    ]);
  });
});

describe("progression", () => {
  it("une évolution demande 4 cases de progression, qui se vident", () => {
    const early = reduce(guardian, { type: "takeAdvancement", kind: "moment" });
    expect(early).toBe(guardian);
    const ready = reduce(guardian, { type: "setGrowth", value: 4 });
    expect(sheetOf(ready).growth.advancementReady).toBe(true);
    const advanced = reduce(ready, { type: "takeAdvancement", kind: "moment" });
    expect(advanced.state.growth).toBe(0);
    expect(sheetOf(advanced).moment).toEqual({ available: true, usable: true });
  });

  it("chaque évolution a un nombre de cases limité", () => {
    const take = (character: AvatarCharacter) =>
      reduce(reduce(character, { type: "setGrowth", value: 4 }), {
        type: "takeAdvancement",
        kind: "playbook_move",
      });
    const twice = take(take(guardian));
    expect(twice.advancements).toHaveLength(2);
    // Troisième fois : refusée, les cases de progression restent cochées.
    const third = take(twice);
    expect(third.advancements).toHaveLength(2);
    expect(third.state.growth).toBe(4);
  });

  it("le moment d'équilibre s'utilise au centre, puis se débloque de nouveau", () => {
    const unlocked = build(
      { type: "addAdvancement", kind: "moment" },
      { type: "setBalance", value: 1 },
    );
    expect(sheetOf(unlocked).moment).toEqual({ available: true, usable: false });
    expect(reduce(unlocked, { type: "useMoment" })).toBe(unlocked);
    const used = reduce(reduce(unlocked, { type: "centerBalance" }), { type: "useMoment" });
    expect(sheetOf(used).moment.available).toBe(false);
    const again = reduce(used, { type: "addAdvancement", kind: "moment" });
    expect(sheetOf(again).moment).toEqual({ available: true, usable: true });
  });

  it("une évolution de caractéristique compte dans le calcul", () => {
    const character = build(
      { type: "setGrowth", value: 4 },
      { type: "takeAdvancement", kind: "stat", stat: "creativity" },
    );
    expect(sheetOf(character).stats.creativity.total).toBe(1);
  });
});

describe("particularité du livret", () => {
  it("des cases libres, bornées par leur maximum", () => {
    const character = build(
      { type: "addFeatureBox", box: { id: "b", label: "Confiance", max: 3, value: 5 } },
      { type: "updateFeatureBox", id: "b", changes: { max: 2 } },
    );
    expect(character.feature.boxes).toEqual([{ id: "b", label: "Confiance", max: 2, value: 2 }]);
  });
});
