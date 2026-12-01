/**
 * Vérifie le dictionnaire anglais : chaque texte passé à `t` ou `tc` dans le
 * code a sa traduction, chaque traduction sert, et les repères `{0}`… sont
 * les mêmes des deux côtés.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { SERVER_MESSAGES } from "./api.ts";
import { EN } from "./locales/en.ts";
import { t } from "./translate.ts";

const SOURCE = new URL(".", import.meta.url).pathname;

/** Tous les fichiers source de l'application, hors tests et dictionnaires. */
function sourceFiles(directory: string): string[] {
  return readdirSync(directory).flatMap((name) => {
    const path = join(directory, name);
    if (statSync(path).isDirectory()) return name === "locales" ? [] : sourceFiles(path);
    return /\.tsx?$/.test(name) && !name.includes(".test.") ? [path] : [];
  });
}

/** Les clés écrites dans le code : `t("…")` et `tc("contexte", "…")`. */
function usedKeys(): Set<string> {
  const keys = new Set<string>(SERVER_MESSAGES);
  for (const file of sourceFiles(SOURCE)) {
    const text = readFileSync(file, "utf8");
    for (const match of text.matchAll(/\bt\(\s*("(?:[^"\\]|\\.)*")/g)) {
      keys.add(JSON.parse(match[1] ?? '""') as string);
    }
    for (const match of text.matchAll(/\btc\(\s*"([^"]+)",\s*("(?:[^"\\]|\\.)*")/g)) {
      const word = JSON.parse(match[2] ?? '""') as string;
      keys.add(`${match[1]}|${word}`);
      keys.add(word);
    }
  }
  return keys;
}

describe("traductions anglaises", () => {
  const used = usedKeys();

  it("traduit chaque texte de l'interface", () => {
    const missing = [...used].filter((key) => !(key in EN));
    expect(missing).toEqual([]);
  });

  it("ne garde pas de traduction inutilisée", () => {
    const unused = Object.keys(EN).filter((key) => !used.has(key));
    expect(unused).toEqual([]);
  });

  it("garde les mêmes repères des deux côtés", () => {
    const markers = (text: string) => [...text.matchAll(/\{\w+\}/g)].map((m) => m[0]).sort();
    const mismatched = Object.entries(EN).filter(
      ([key, value]) => markers(key).join() !== markers(value).join(),
    );
    expect(mismatched).toEqual([]);
  });
});

describe("t", () => {
  it("laisse le français tel quel et remplit les repères", () => {
    expect(t("Créer un personnage")).toBe("Créer un personnage");
    expect(t("Niveau {0}", [3])).toBe("Niveau 3");
    expect(t("Rien {0}")).toBe("Rien {0}");
  });
});
