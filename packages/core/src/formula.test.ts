import { describe, expect, it } from "vitest";
import { evaluateFormula, FormulaError, isValidFormula, type FormulaScope } from "./formula.ts";

/** Variables de test : un personnage avec DEX +2, CON +2, CHA +4. */
const scope: FormulaScope = (name) =>
  ({ "mod.dex": 2, "mod.con": 2, "mod.cha": 4, prof: 3, "class.bard.level": 5 })[name];

describe("evaluateFormula", () => {
  it("évalue un nombre seul", () => {
    expect(evaluateFormula("13", scope)).toBe(13);
  });

  it("respecte la priorité des opérateurs et les parenthèses", () => {
    expect(evaluateFormula("2 + 3 * 4", scope)).toBe(14);
    expect(evaluateFormula("(2 + 3) * 4", scope)).toBe(20);
    expect(evaluateFormula("10 - 4 - 3", scope)).toBe(3);
  });

  it("lit les variables à points", () => {
    expect(evaluateFormula("10 + mod.dex + mod.con", scope)).toBe(14);
    expect(evaluateFormula("class.bard.level", scope)).toBe(5);
  });

  it("gère le moins unaire", () => {
    expect(evaluateFormula("-mod.cha + 1", scope)).toBe(-3);
  });

  it("applique les fonctions", () => {
    expect(evaluateFormula("max(1, mod.cha)", scope)).toBe(4);
    expect(evaluateFormula("min(mod.dex, 0)", scope)).toBe(0);
    expect(evaluateFormula("floor(prof / 2)", scope)).toBe(1);
    expect(evaluateFormula("ceil(prof / 2)", scope)).toBe(2);
  });

  it("compte les paliers atteints avec step", () => {
    // Nombre de rages du barbare : 2, puis +1 aux niveaux 3, 6, 12 et 17.
    const rages = (level: number) => evaluateFormula("2 + step(level, 3, 6, 12, 17)", () => level);
    expect([1, 2, 3, 5, 6, 12, 16, 17, 20].map(rages)).toEqual([2, 2, 3, 3, 4, 5, 5, 6, 6]);
  });

  it("refuse une variable inconnue", () => {
    expect(() => evaluateFormula("mod.luck", scope)).toThrow(FormulaError);
  });

  it("refuse la division par zéro", () => {
    expect(() => evaluateFormula("1 / 0", scope)).toThrow(FormulaError);
  });
});

describe("isValidFormula", () => {
  it("accepte les formules bien formées", () => {
    expect(isValidFormula("8 + prof + mod.cha")).toBe(true);
    expect(isValidFormula("  max( 1 , mod.cha )  ")).toBe(true);
  });

  it("refuse les formules mal formées ou dangereuses", () => {
    expect(isValidFormula("")).toBe(false);
    expect(isValidFormula("1 +")).toBe(false);
    expect(isValidFormula("(1 + 2")).toBe(false);
    expect(isValidFormula("1 2")).toBe(false);
    expect(isValidFormula("process.exit(1)")).toBe(false);
    expect(isValidFormula("a; b")).toBe(false);
    expect(isValidFormula("max()")).toBe(false);
    expect(isValidFormula("1 + ".repeat(100) + "1")).toBe(false);
  });
});
