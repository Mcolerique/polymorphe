/** Fichier d'un personnage : export puis relecture, nom du fichier, fichiers refusés. */
import { describe, expect, it } from "vitest";
import {
  CharacterFileError,
  characterFileName,
  characterToFile,
  parseCharacterFile,
} from "./characterFile.ts";
import type { StoredCharacter } from "./api.ts";

const stored: StoredCharacter = {
  id: "c1",
  systemId: "dnd5e",
  name: "Élarion d'Ombre",
  revision: 3,
  updatedAt: "2026-12-05T10:00:00.000Z",
  portrait: null,
  data: { identity: { name: "Élarion d'Ombre" }, levels: [] },
};

describe("fichier de personnage", () => {
  it("se relit tel qu'il a été exporté", () => {
    const text = characterToFile(stored, new Date("2026-12-05T12:00:00.000Z"));
    expect(JSON.parse(text)).toMatchObject({
      format: "polymorphe.character",
      version: 1,
      exportedAt: "2026-12-05T12:00:00.000Z",
    });
    expect(parseCharacterFile(text)).toEqual({
      systemId: "dnd5e",
      data: stored.data,
    });
  });

  it("porte le nom du personnage, sans accents ni signes", () => {
    expect(characterFileName("Élarion d'Ombre", "dnd5e")).toBe("elarion-d-ombre.dnd5e.json");
    expect(characterFileName("  ", "cpr")).toBe("personnage.cpr.json");
  });

  it("refuse ce qui n'est pas un fichier de personnage", () => {
    const refused = (text: string) => () => parseCharacterFile(text);
    expect(refused("pas du JSON")).toThrow(CharacterFileError);
    expect(refused('{"format":"autre"}')).toThrow(/pas un fichier de personnage/);
    expect(refused("null")).toThrow(/pas un fichier de personnage/);
    expect(refused('{"format":"polymorphe.character","version":2}')).toThrow(/plus récente/);
    expect(refused('{"format":"polymorphe.character","version":1,"systemId":"dnd5e"}')).toThrow(
      /incomplet/,
    );
  });
});
