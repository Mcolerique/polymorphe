import { describe, expect, it } from "vitest";
import { contentEntrySchema, featureSchema } from "@polymorphe/dnd5e";
import { featureSummary, sourceFeatureSummary } from "./featureSummary.ts";

/** Aucun contenu : les cibles se traduisent sans chercher d'objet. */
const find = () => undefined;

describe("résumé d'une capacité sans texte", () => {
  it("décrit les maîtrises, sauvegardes, langues et choix", () => {
    const feature = featureSchema.parse({
      id: "proficiencies",
      name: { en: "Maîtrises" },
      effects: [
        { type: "proficiency", target: "armor:light" },
        { type: "proficiency", target: "weapon:simple" },
        { type: "proficiency", target: "save:dex" },
        { type: "grant", kind: "language", value: "elvish" },
      ],
      choices: [
        {
          id: "skills",
          count: 2,
          options: ["skill:stealth", "skill:arcana"],
          effects: [{ type: "proficiency", target: "$choice" }],
        },
        {
          id: "languages",
          count: 1,
          effects: [{ type: "grant", kind: "language", value: "$choice" }],
        },
      ],
    });
    expect(featureSummary(feature, find)).toEqual([
      "Maîtrises : Armures légères, Armes courantes.",
      "Jets de sauvegarde : Dextérité.",
      "Langues : Elfique.",
      "2 au choix parmi : Discrétion, Arcanes.",
      "1 langue(s) au choix.",
    ]);
  });

  it("ne dit rien d'une capacité sans effet ni choix", () => {
    const feature = featureSchema.parse({ id: "vide", name: { en: "Aptitude" } });
    expect(featureSummary(feature, find)).toEqual([]);
  });
});

describe("résumé d'une capacité de la fiche calculée", () => {
  it("retrouve la capacité d'origine par sa source", () => {
    const artificer = contentEntrySchema.parse({
      type: "class",
      id: "class:artificier",
      revision: 1,
      name: { en: "Artificier" },
      data: {
        hitDie: 8,
        features: [
          {
            id: "starting-proficiencies",
            name: { en: "Maîtrises" },
            effects: [{ type: "proficiency", target: "save:con" }],
          },
        ],
      },
    });
    const lookup = (id: string) => (id === artificer.id ? artificer : undefined);
    expect(sourceFeatureSummary("class:artificier#starting-proficiencies", lookup)).toEqual([
      "Jets de sauvegarde : Constitution.",
    ]);
    expect(sourceFeatureSummary("class:inconnue#x", lookup)).toEqual([]);
  });
});
