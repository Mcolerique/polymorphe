/**
 * Fiches à imprimer : chaque jeu rend sa fiche en lecture seule, avec les
 * valeurs calculées, l'état de partie en cases et les textes du personnage.
 * Rendu côté serveur : pas besoin de navigateur pour lire le HTML produit.
 */
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
  avatar,
  contentEntrySchema as avatarEntrySchema,
  type AvatarContentEntry,
} from "@polymorphe/avatar";
import { cpr } from "@polymorphe/cpr";
import { contentEntrySchema as dnd5eEntrySchema, dnd5e } from "@polymorphe/dnd5e";
import type { StoredCharacter } from "../api.ts";
import { AvatarPrint } from "../avatar/AvatarPrint.tsx";
import { CprPrint } from "../cpr/CprPrint.tsx";
import { Dnd5ePrint } from "../sheet/Dnd5ePrint.tsx";
import { latestById } from "./latest.ts";

const ref = (id: string, revision = 1) => ({ id, revision });

/** Un personnage tel que l'API le renvoie. */
function stored<Data>(systemId: string, data: Data): StoredCharacter<Data> {
  return {
    id: "00000000-0000-4000-8000-000000000042",
    systemId,
    name: "",
    updatedAt: "2026-12-06T10:00:00.000Z",
    data,
  } as StoredCharacter<Data>;
}

/** Nombre de cases cochées dans le HTML d'une rangée (`aria-label` « … : 2 / 4 »). */
function checks(html: string, label: string): string | undefined {
  return new RegExp(`aria-label="${label} : (\\d+ / \\d+)"`).exec(html)?.[1];
}

describe("latestById", () => {
  it("garde la révision la plus récente de chaque entrée", () => {
    const entry = (id: string, revision: number) => ({
      id,
      revision,
      type: "x",
      name: { en: id },
      data: null,
    });
    const map = latestById([entry("a", 2), entry("b", 1)], [entry("a", 1), entry("b", 3)]);
    expect(map.get("a")?.revision).toBe(2);
    expect(map.get("b")?.revision).toBe(3);
  });
});

describe("fiche D&D 5e à imprimer", () => {
  const entries = [
    dnd5eEntrySchema.parse({
      type: "spell",
      id: "spell:test-spark",
      revision: 1,
      name: { en: "Spark", fr: "Étincelle" },
      data: {
        level: 0,
        school: "evocation",
        castingTime: { fr: "1 action", en: "1 action" },
        range: { fr: "9 mètres", en: "30 feet" },
        duration: { fr: "Instantanée", en: "Instantaneous" },
        components: ["V"],
        description: { fr: "Une étincelle d'essai.", en: "A test spark." },
      },
    }),
    dnd5eEntrySchema.parse({
      type: "item",
      id: "item:test-club",
      revision: 1,
      name: { en: "Test club", fr: "Gourdin d'essai" },
      data: { kind: "weapon", category: "simple", damage: { dice: "1d4", type: "bludgeoning" } },
    }),
  ];
  const character = dnd5e.create();
  character.identity.name = "Élarion";
  character.identity.backstory = "Né sur la côte.";
  character.spells = [
    { spellRef: ref("spell:test-spark"), source: { kind: "other", label: "Don" }, prepared: true },
  ];
  character.inventory = [
    {
      instanceId: "club",
      ref: ref("item:test-club"),
      quantity: 1,
      equipped: true,
      attuned: false,
    },
    // Un objet rangé dans un contenant qui n'existe plus revient à la racine.
    {
      instanceId: "coin",
      ref: ref("item:lost"),
      quantity: 3,
      equipped: false,
      attuned: false,
      containerId: "gone",
    },
  ];
  character.currency.gp = 12;
  character.state.deathSaves.failures = 2;
  const html = renderToStaticMarkup(
    <Dnd5ePrint
      loaded={{ stored: stored("dnd5e", character), entries: entries as never, extra: [] }}
    />,
  );

  it("imprime l'identité, les caractéristiques et les attaques", () => {
    expect(html).toContain("Élarion");
    expect(html).toContain("Gourdin d&#x27;essai");
    expect(html).toMatch(/po<\/span><span class="tabular-nums">12</);
    expect(html).toContain("×3");
  });

  it("imprime les sorts avec leur texte et l'état de partie en cases", () => {
    expect(html).toContain("Étincelle");
    expect(html).toContain("Une étincelle d&#x27;essai.");
    expect(checks(html, "Échecs")).toBe("2 / 3");
  });

  it("laisse des lignes à remplir pour les textes vides", () => {
    expect(html).toContain("Né sur la côte.");
    expect(html).toMatch(/aria-hidden="true"><div class="h-5/);
  });
});

describe("fiche Cyberpunk RED à imprimer", () => {
  const character = cpr.create();
  character.identity.handle = "Vesper";
  character.roles = [{ role: "solo", rank: 4 }];
  character.homebrew = [
    {
      type: "weapon",
      id: "weapon:homebrew-pistol",
      revision: 1,
      name: { en: "Test pistol", fr: "Pistolet d'essai" },
      data: { skill: "handgun", damage: "2d6", rof: 2, magazine: 10 },
    },
    {
      type: "armor",
      id: "armor:homebrew-jacket",
      revision: 1,
      name: { en: "Test jacket", fr: "Veste d'essai" },
      data: { location: "body", sp: 9 },
    },
  ] as never;
  character.inventory = [
    {
      instanceId: "p",
      ref: ref("weapon:homebrew-pistol"),
      quantity: 1,
      equipped: true,
      ablation: 0,
    },
    {
      instanceId: "j",
      ref: ref("armor:homebrew-jacket"),
      quantity: 1,
      equipped: true,
      ablation: 2,
    },
  ];
  character.state.criticalInjuries = ["Côte cassée"];
  character.state.luckSpent = 2;
  const sheet = cpr.schema.parse(character);
  const html = renderToStaticMarkup(
    <CprPrint loaded={{ stored: stored("cpr", sheet), entries: [], extra: [] }} />,
  );

  it("imprime le pseudo, les rôles et les compétences", () => {
    expect(html).toContain("Vesper");
    expect(html).toContain("Conscience tactique 4");
    // Feuilles à l'italienne, comme la feuille du jeu.
    expect(html).toContain("[page:landscape]");
    expect(html).toContain("Athlétisme");
  });

  it("imprime les armes, les armures abîmées et les blessures", () => {
    expect(html).toContain("Pistolet d&#x27;essai");
    expect(html).toContain("Veste d&#x27;essai (7/9)");
    expect(html).toContain("Côte cassée");
    expect(checks(html, "Chance dépensée")).toMatch(/^2 \//);
  });
});

describe("fiche Avatar Legends à imprimer", () => {
  const playbook = avatarEntrySchema.parse({
    type: "playbook",
    id: "playbook:test-guardian",
    revision: 1,
    name: { en: "Test guardian", fr: "Gardien d'essai" },
    data: {
      stats: { creativity: 0, focus: 1, harmony: -1, passion: 1 },
      principles: [
        { en: "Duty", fr: "Devoir" },
        { en: "Freedom", fr: "Liberté" },
      ],
      feature: { name: { en: "Oath", fr: "Serment" } },
      moves: [{ id: "steady", name: { en: "Steady", fr: "Inébranlable" } }],
      momentOfBalance: { en: "A calm moment.", fr: "Un instant de calme." },
      growthQuestion: { en: "Did you keep your oath?", fr: "Avez-vous tenu parole ?" },
    },
  }) as AvatarContentEntry;
  const character = avatar.create();
  character.identity.name = "Kiran";
  character.playbook = ref(playbook.id);
  character.moves = [{ playbook: ref(playbook.id), moveId: "steady" }];
  character.balance = { value: 1, center: 0 };
  character.feature.boxes = [{ id: "b", label: "Serments", max: 4, value: 1 }];
  character.state.fatigue = 2;
  character.state.conditions = ["angry"];
  character.advancements = [{ kind: "stat", stat: "focus" }];
  const html = renderToStaticMarkup(
    <AvatarPrint
      loaded={{ stored: stored("avatar", character), entries: [playbook], extra: [] }}
    />,
  );

  it("imprime le livret, l'équilibre et les manœuvres", () => {
    expect(html).toContain("Gardien d&#x27;essai");
    expect(html).toContain("Devoir : +1");
    expect(html).toContain("Équilibre +1, centre 0");
    expect(html).toContain("Inébranlable");
    expect(html).toContain("Un instant de calme.");
    expect(html).toContain("Avez-vous tenu parole ?");
  });

  it("imprime la fatigue, la particularité et les évolutions", () => {
    expect(checks(html, "Fatigue")).toBe("2 / 5");
    expect(checks(html, "Serments")).toBe("1 / 4");
    expect(html).toContain("Concentration");
  });
});
