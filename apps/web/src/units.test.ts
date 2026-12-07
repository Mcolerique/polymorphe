/**
 * Unités de D&D 5e : mètres et kilogrammes en français, pieds et livres en
 * anglais ; le contenu reste en pieds et en livres.
 */
import { afterEach, describe, expect, it, vi } from "vitest";

/** Charge le module d'unités avec l'interface dans une langue donnée. */
async function unitsIn(language: "fr" | "en") {
  vi.resetModules();
  vi.stubGlobal("window", {});
  vi.stubGlobal("localStorage", { getItem: () => language });
  return import("./units.ts");
}

afterEach(() => vi.unstubAllGlobals());

describe("unités en français", () => {
  it("affiche des mètres et des kilogrammes, comme les livres français", async () => {
    const units = await unitsIn("fr");
    expect([30, 25, 5].map(units.feetToMeters)).toEqual([9, 7.5, 1.5]);
    expect(units.distance(30)).toBe("9 m");
    expect(units.weight(15)).toBe("7.5 kg");
    expect(units.weightValue(0.25)).toBe(0.13);
    expect(units.DISTANCE_STEP).toBe(1.5);
  });

  it("ramène les saisies en pieds et en livres", async () => {
    const units = await unitsIn("fr");
    expect(units.distanceFromInput(9)).toBe(30);
    expect(units.distanceFromInput(units.distanceValue(25))).toBe(25);
    expect(units.weightFromInput(7.5)).toBe(15);
  });
});

describe("unités en anglais", () => {
  it("affiche les pieds et les livres du contenu, sans conversion", async () => {
    const units = await unitsIn("en");
    expect(units.distance(30)).toBe("30 ft");
    expect(units.weight(15)).toBe("15 lb");
    expect(units.distanceValue(25)).toBe(25);
    expect(units.distanceFromInput(60)).toBe(60);
    expect(units.weightFromInput(3)).toBe(3);
    expect(units.DISTANCE_STEP).toBe(5);
  });
});
