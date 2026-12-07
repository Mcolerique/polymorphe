import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "./app.ts";
import { syncSystemContent } from "./content.ts";
import { openDatabase, type DatabaseHandle } from "./database.ts";
import { systems } from "./systems.ts";

let database: DatabaseHandle;
let app: ReturnType<typeof createApp>;
/** Sessions : l'admin, et deux joueurs inscrits. */
let admin = "";
let alice = "";
let bob = "";

/** Lit le corps JSON d'une réponse, au type libre : les tests en vérifient la forme. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function body(response: Response | Promise<Response>): Promise<any> {
  return (await response).json();
}

function send(method: string, path: string, data: unknown, cookie: string) {
  return app.request(path, {
    method,
    headers: { "content-type": "application/json", cookie },
    ...(data === undefined ? {} : { body: JSON.stringify(data) }),
  });
}

const get = (path: string, cookie: string) => app.request(path, { headers: { cookie } });
const cookieOf = (response: Response) => response.headers.get("set-cookie")?.split(";")[0] ?? "";

/** Inscrit un joueur et renvoie sa session. */
async function register(username: string): Promise<string> {
  const response = await send(
    "POST",
    "/auth/register",
    { username, password: "un-secret-solide" },
    "",
  );
  return cookieOf(response);
}

beforeAll(async () => {
  database = await openDatabase();
  const system = systems.get("dnd5e")!;
  await syncSystemContent(database.db, system.id, system.loadContent());
  app = createApp(database.db);
  admin = cookieOf(
    await send("POST", "/auth/setup", { username: "Admin", password: "un-secret-solide" }, ""),
  );
  alice = await register("alice");
  bob = await register("bob");
});

afterAll(() => database.close());

/** Un anneau de protection maison, au format du contenu D&D 5e. */
const ring = {
  type: "item",
  name: { en: "Anneau de lune", fr: "Anneau de lune" },
  tags: ["Anneau", "lune"],
  data: {
    kind: "gear",
    weight: 0,
    requiresAttunement: true,
    effects: [{ type: "bonus", target: "ac", value: "1", when: "attuned" }],
  },
};

describe("workshop", () => {
  let id = "";

  it("crée une entrée privée, visible de son seul auteur", async () => {
    const response = await send("POST", "/workshop/dnd5e/entries", ring, alice);
    expect(response.status).toBe(201);
    const { entry } = await body(response);
    id = entry.id;
    expect(id).toMatch(/^item:anneau-de-lune-[0-9a-f]{6}$/);
    expect(entry).toMatchObject({
      visibility: "private",
      currentRevision: 1,
      tags: ["anneau", "lune"],
    });

    expect((await get(`/workshop/dnd5e/entries/${id}`, alice)).status).toBe(200);
    expect((await get(`/workshop/dnd5e/entries/${id}`, bob)).status).toBe(404);
    const mine = await body(get("/workshop/dnd5e/entries?scope=mine", alice));
    expect(mine.entries.map((entry: { id: string }) => entry.id)).toEqual([id]);
  });

  it("refuse un contenu invalide, ou d'un type non pris en charge", async () => {
    const invalid = await send(
      "POST",
      "/workshop/dnd5e/entries",
      { ...ring, data: { ...ring.data, effects: [{ type: "bonus", target: "ac", value: "1 +" }] } },
      alice,
    );
    expect(invalid.status).toBe(400);
    expect((await body(invalid)).error.code).toBe("invalid-entry");
    const wrongType = await send(
      "POST",
      "/workshop/dnd5e/entries",
      // Tous les types D&D sont créables : celui-ci appartient à Cyberpunk RED.
      { ...ring, type: "weapon" },
      alice,
    );
    expect(wrongType.status).toBe(400);
    expect((await body(wrongType)).error.code).toBe("invalid-type");
  });

  it("crée une classe et sa sous-classe", async () => {
    const cls = {
      type: "class",
      name: { en: "Arpenteur", fr: "Arpenteur" },
      tags: [],
      data: {
        hitDie: 10,
        subclassLevel: 3,
        multiclassPrerequisites: [[{ ability: "wis", minimum: 13 }]],
        features: [
          {
            id: "starting-proficiencies",
            name: { en: "Maîtrises" },
            only: "starting",
            effects: [{ type: "proficiency", target: "save:wis" }],
          },
        ],
      },
    };
    const created = await send("POST", "/workshop/dnd5e/entries", cls, alice);
    expect(created.status).toBe(201);
    const classId = (await body(created)).entry.id;
    expect(classId).toMatch(/^class:arpenteur-[0-9a-f]{6}$/);
    const subclass = {
      type: "subclass",
      name: { en: "Voie des cimes" },
      tags: [],
      data: { classId, features: [{ id: "f", name: { en: "Pied sûr" }, level: 3 }] },
    };
    expect((await send("POST", "/workshop/dnd5e/entries", subclass, alice)).status).toBe(201);
    // Un dé de vie absent est refusé.
    const broken = { ...cls, data: { ...cls.data, hitDie: undefined } };
    expect((await send("POST", "/workshop/dnd5e/entries", broken, alice)).status).toBe(400);
  });

  it("crée un don et un historique", async () => {
    const feat = {
      type: "feat",
      name: { en: "Vigilant" },
      tags: [],
      data: {
        description: { en: "Toujours sur ses gardes." },
        prerequisites: [[{ ability: "wis", minimum: 13 }]],
        features: [
          {
            id: "alert",
            name: { en: "Vigilant" },
            effects: [{ type: "bonus", target: "initiative", value: "5" }],
          },
        ],
      },
    };
    const createdFeat = await send("POST", "/workshop/dnd5e/entries", feat, alice);
    expect(createdFeat.status).toBe(201);
    expect((await body(createdFeat)).entry.id).toMatch(/^feat:vigilant-[0-9a-f]{6}$/);
    const background = {
      type: "background",
      name: { en: "Batelier" },
      tags: [],
      data: {
        description: { en: "A grandi sur le fleuve." },
        features: [
          {
            id: "proficiencies",
            name: { en: "Maîtrises" },
            effects: [{ type: "proficiency", target: "skill:athletics" }],
          },
        ],
      },
    };
    expect((await send("POST", "/workshop/dnd5e/entries", background, alice)).status).toBe(201);
    // Un prérequis sans score minimum est refusé.
    const broken = { ...feat, data: { ...feat.data, prerequisites: [[{ ability: "wis" }]] } };
    expect((await send("POST", "/workshop/dnd5e/entries", broken, alice)).status).toBe(400);
  });

  it("publie : l'entrée devient visible et utilisable par tous", async () => {
    expect(
      (
        await send(
          "POST",
          `/workshop/dnd5e/entries/${id}/visibility`,
          { visibility: "published" },
          bob,
        )
      ).status,
    ).toBe(404);
    const published = await send(
      "POST",
      `/workshop/dnd5e/entries/${id}/visibility`,
      { visibility: "published" },
      alice,
    );
    expect(published.status).toBe(200);
    expect((await get(`/workshop/dnd5e/entries/${id}`, bob)).status).toBe(200);
    // Le contenu servi aux fiches l'inclut.
    const content = await body(get("/systems/dnd5e/content?type=item", bob));
    expect(content.entries.some((entry: { id: string }) => entry.id === id)).toBe(true);
  });

  it("trouve par nom ou mot-clé, sans tenir compte des accents", async () => {
    const byName = await body(get("/workshop/dnd5e/entries?q=ANNEAU%20lune", bob));
    expect(byName.entries.map((entry: { id: string }) => entry.id)).toEqual([id]);
    // `all` inclut le contenu officiel, pour repérer les doublons.
    const all = await body(get("/workshop/dnd5e/entries?scope=all&type=item&q=protection", bob));
    expect(all.entries.map((entry: { id: string }) => entry.id)).toContain(
      "item:ring-of-protection",
    );
  });

  it("révise : seul l'auteur crée une nouvelle révision, l'ancienne reste lisible", async () => {
    const revised = {
      name: ring.name,
      tags: ring.tags,
      data: {
        ...ring.data,
        effects: [{ type: "bonus", target: "ac", value: "2", when: "attuned" }],
      },
    };
    expect((await send("PUT", `/workshop/dnd5e/entries/${id}`, revised, bob)).status).toBe(403);
    const response = await send("PUT", `/workshop/dnd5e/entries/${id}`, revised, alice);
    expect((await body(response)).entry.currentRevision).toBe(2);

    const detail = await body(get(`/workshop/dnd5e/entries/${id}`, bob));
    expect(detail.revisions.map((revision: { revision: number }) => revision.revision)).toEqual([
      1, 2,
    ]);
    expect(detail.entry.data.effects[0].value).toBe("2");
    const first = await body(get(`/workshop/dnd5e/entries/${id}?revision=1`, bob));
    expect(first.entry.data.effects[0].value).toBe("1");

    // Une fiche restée sur la révision 1 la retrouve.
    const resolved = await body(
      send("POST", "/systems/dnd5e/content/resolve", { refs: [{ id, revision: 1 }] }, bob),
    );
    expect(resolved.entries).toEqual([expect.objectContaining({ id, revision: 1, type: "item" })]);
  });

  it("archive : retirée des listes, toujours lisible par les fiches", async () => {
    expect(
      (await send("POST", `/workshop/dnd5e/entries/${id}/archive`, { archived: true }, bob)).status,
    ).toBe(403);
    // Un admin peut archiver le contenu des autres.
    expect(
      (await send("POST", `/workshop/dnd5e/entries/${id}/archive`, { archived: true }, admin))
        .status,
    ).toBe(200);
    const list = await body(get("/workshop/dnd5e/entries", bob));
    expect(list.entries.some((entry: { id: string }) => entry.id === id)).toBe(false);
    const content = await body(get("/systems/dnd5e/content?type=item", bob));
    expect(content.entries.some((entry: { id: string }) => entry.id === id)).toBe(false);
    const resolved = await body(
      send("POST", "/systems/dnd5e/content/resolve", { refs: [{ id, revision: 2 }] }, bob),
    );
    expect(resolved.entries).toHaveLength(1);
    // L'auteur retrouve ses archives et peut restaurer.
    const archived = await body(get("/workshop/dnd5e/entries?scope=mine&archived=true", alice));
    expect(archived.entries.map((entry: { id: string }) => entry.id)).toEqual([id]);
    expect(
      (await send("POST", `/workshop/dnd5e/entries/${id}/archive`, { archived: false }, alice))
        .status,
    ).toBe(200);
  });

  it("ne révèle pas les entrées privées des autres, même par leur révision", async () => {
    const created = await body(
      send("POST", "/workshop/dnd5e/entries", { ...ring, name: { en: "Secret" } }, bob),
    );
    const resolved = await body(
      send(
        "POST",
        "/systems/dnd5e/content/resolve",
        { refs: [{ id: created.entry.id, revision: 1 }] },
        alice,
      ),
    );
    expect(resolved.entries).toEqual([]);
  });

  it("crée un sort", async () => {
    const spell = {
      type: "spell",
      name: { en: "Rayon de lune pâle", fr: "Rayon de lune pâle" },
      data: {
        level: 2,
        school: "evocation",
        castingTime: { en: "1 action" },
        range: { en: "18 m" },
        duration: { en: "Instantanée" },
        components: ["V", "S"],
        description: { en: "Un rayon froid frappe une cible." },
        classes: ["class:bard"],
      },
    };
    const response = await send("POST", "/workshop/dnd5e/entries", spell, alice);
    expect(response.status).toBe(201);
  });
});

describe("races et sous-races", () => {
  /** Un changelin, tel que l'éditeur de races le produit. */
  const changeling = {
    type: "race",
    name: { en: "Changelin", fr: "Changelin" },
    data: {
      speed: 30,
      size: "medium",
      features: [
        {
          id: "ability-scores",
          name: { en: "Augmentation de caractéristiques" },
          level: 1,
          effects: [{ type: "bonus", target: "ability:cha", value: "2" }],
          choices: [
            {
              id: "choice-1",
              count: 1,
              options: ["str", "dex", "con", "int", "wis"],
              effects: [{ type: "bonus", target: "ability:$choice", value: "1" }],
            },
          ],
        },
        {
          id: "instincts",
          name: { en: "Instincts de changelin" },
          level: 1,
          effects: [],
          choices: [
            {
              id: "choice-1",
              count: 2,
              options: [
                "skill:deception",
                "skill:insight",
                "skill:intimidation",
                "skill:persuasion",
              ],
              effects: [{ type: "proficiency", target: "$choice", level: "full" }],
            },
          ],
        },
      ],
    },
  };

  it("crée une race avec ses traits et ses choix", async () => {
    const response = await send(
      "POST",
      "/workshop/dnd5e/entries",
      { ...changeling, visibility: "published" },
      alice,
    );
    expect(response.status).toBe(201);
    const { entry } = await body(response);
    expect(entry.id).toMatch(/^race:changelin-/);

    // Une sous-race s'y rattache.
    const subrace = await send(
      "POST",
      "/workshop/dnd5e/entries",
      {
        type: "subrace",
        name: { en: "Changelin des brumes" },
        data: { raceId: entry.id, features: [] },
      },
      alice,
    );
    expect(subrace.status).toBe(201);

    // Publiée, la race est proposée aux fiches des autres joueurs.
    const content = await body(get("/systems/dnd5e/content?type=race", bob));
    expect(content.entries.some((race: { id: string }) => race.id === entry.id)).toBe(true);
  });

  it("refuse un trait sans nom ou un choix sans réponse attendue", async () => {
    const broken = structuredClone(changeling);
    broken.data.features[1]!.choices[0]!.count = 0;
    const response = await send("POST", "/workshop/dnd5e/entries", broken, alice);
    expect(response.status).toBe(400);
  });
});

describe("monstres", () => {
  it("sert les monstres du SRD au workshop, pas aux fiches", async () => {
    const all = await body(get("/workshop/dnd5e/entries?scope=all&type=monster&q=goblin", bob));
    expect(all.entries.map((entry: { id: string }) => entry.id)).toContain("monster:goblin");
    const sheets = await body(get("/systems/dnd5e/content?exclude=monster", bob));
    expect(sheets.entries.some((entry: { type: string }) => entry.type === "monster")).toBe(false);
  });

  it("crée un monstre à partir d'un monstre officiel", async () => {
    const { entry: goblin } = await body(get("/workshop/dnd5e/entries/monster:goblin", alice));
    const response = await send(
      "POST",
      "/workshop/dnd5e/entries",
      {
        type: "monster",
        name: { en: "Gobelin des cavernes", fr: "Gobelin des cavernes" },
        data: {
          ...goblin.data,
          challenge: "1/2",
          xp: 100,
          hitPoints: { average: 12, dice: "3d6+2" },
        },
      },
      alice,
    );
    expect(response.status).toBe(201);
    const invalid = await send(
      "POST",
      "/workshop/dnd5e/entries",
      { type: "monster", name: { en: "Raté" }, data: { ...goblin.data, challenge: "3/4" } },
      alice,
    );
    expect(invalid.status).toBe(400);
  });

  it("garde une image intégrée, et refuse une adresse externe", async () => {
    const { entry: goblin } = await body(get("/workshop/dnd5e/entries/monster:goblin", alice));
    const draft = (image: string) => ({
      type: "monster",
      name: { en: "Gobelin illustré" },
      data: { ...goblin.data, image },
    });
    const image = "data:image/jpeg;base64,/9j/4AAQSkZJRg==";
    const created = await send("POST", "/workshop/dnd5e/entries", draft(image), alice);
    expect(created.status).toBe(201);
    const { id } = (await body(created)).entry;
    expect((await body(get(`/workshop/dnd5e/entries/${id}`, alice))).entry.data.image).toBe(image);
    const external = draft("https://example.test/gobelin.jpg");
    expect((await send("POST", "/workshop/dnd5e/entries", external, alice)).status).toBe(400);
  });
});

describe("Cyberpunk RED", () => {
  /** Une arme saisie par un joueur : aucun contenu n'est livré pour ce système. */
  const pistol = {
    type: "weapon",
    name: { en: "Pistolet maison", fr: "Pistolet maison" },
    tags: [],
    data: { skill: "handgun", damage: "2d6", rof: 2, magazine: 10 },
  };

  it("crée un personnage, nommé par son pseudo", async () => {
    const created = await send("POST", "/characters", { systemId: "cpr" }, alice);
    expect(created.status).toBe(201);
    const { character } = await body(created);
    const data = { ...character.data, identity: { ...character.data.identity, handle: "Vex" } };
    const saved = await send(
      "PUT",
      `/characters/${character.id}`,
      { data, revision: character.revision },
      alice,
    );
    expect((await body(saved)).character.name).toBe("Vex");
  });

  it("accepte les armes dans le workshop et les sert aux fiches une fois publiées", async () => {
    const response = await send(
      "POST",
      "/workshop/cpr/entries",
      { ...pistol, visibility: "published" },
      alice,
    );
    expect(response.status).toBe(201);
    const { entry } = await body(response);
    expect(entry.id).toMatch(/^weapon:pistolet-maison-[0-9a-f]{6}$/);
    const { entries } = await body(get("/systems/cpr/content", bob));
    expect(entries.map((item: { id: string }) => item.id)).toEqual([entry.id]);
  });

  it("refuse une arme mal formée, et les types de D&D", async () => {
    const invalid = await send(
      "POST",
      "/workshop/cpr/entries",
      { ...pistol, data: { ...pistol.data, damage: "beaucoup" } },
      alice,
    );
    expect(invalid.status).toBe(400);
    expect((await send("POST", "/workshop/cpr/entries", ring, alice)).status).toBe(400);
  });

  it("accepte les modèles de PNJ, que les fiches ne reçoivent pas", async () => {
    const npc = {
      type: "npc",
      name: { en: "Boosterganger" },
      tags: [],
      visibility: "published",
      data: {
        stats: {
          int: 3,
          ref: 6,
          dex: 5,
          tech: 3,
          cool: 4,
          will: 4,
          luck: 3,
          move: 5,
          body: 6,
          emp: 3,
        },
        hitPoints: 35,
        skills: { brawling: 10, handgun: 12 },
        armor: { head: 4, body: 7 },
        weapons: [{ name: "Pistolet lourd", damage: "3d6", rof: 2 }],
        cyberware: ["Cyberœil"],
      },
    };
    const response = await send("POST", "/workshop/cpr/entries", npc, alice);
    expect(response.status).toBe(201);
    const { entry } = await body(response);
    expect(entry.id).toMatch(/^npc:boosterganger-[0-9a-f]{6}$/);
    const sheets = await body(get("/systems/cpr/content?exclude=monster,npc", bob));
    expect(sheets.entries.some((item: { type: string }) => item.type === "npc")).toBe(false);
    const broken = { ...npc, data: { ...npc.data, weapons: [{ name: "Lame", damage: "fort" }] } };
    expect((await send("POST", "/workshop/cpr/entries", broken, alice)).status).toBe(400);
  });
});

describe("import d'un pack", () => {
  /** Un petit pack inventé : une arme et une armure. */
  const pack = [
    {
      type: "weapon",
      name: { en: "Lame de pack", fr: "Lame de pack" },
      tags: ["pack"],
      data: { skill: "melee_weapon", damage: "2d6", rof: 2 },
    },
    {
      type: "armor",
      name: { en: "Gilet de pack", fr: "Gilet de pack" },
      data: { location: "body", sp: 8 },
    },
  ];
  const statuses = (result: { report: { status: string }[] }) =>
    result.report.map((item) => item.status);

  it("annonce ce qui sera créé sans rien écrire en simulation", async () => {
    const response = await send(
      "POST",
      "/workshop/cpr/import",
      { entries: pack, dryRun: true },
      bob,
    );
    expect(response.status).toBe(200);
    const result = await body(response);
    expect(statuses(result)).toEqual(["created", "created"]);
    // Le rapport nomme chaque entrée en texte, pour l'affichage.
    expect(result.report.map((item: { name: unknown }) => item.name)).toEqual([
      "Lame de pack",
      "Gilet de pack",
    ]);
    const mine = await body(get("/workshop/cpr/entries?scope=mine", bob));
    expect(mine.entries).toEqual([]);
  });

  it("crée les entrées, publiées par défaut", async () => {
    const result = await body(send("POST", "/workshop/cpr/import", { entries: pack }, bob));
    expect(statuses(result)).toEqual(["created", "created"]);
    const mine = await body(get("/workshop/cpr/entries?scope=mine", bob));
    expect(mine.entries.map((entry: { visibility: string }) => entry.visibility)).toEqual([
      "published",
      "published",
    ]);
  });

  it("reconnaît les entrées déjà importées et ne révise que ce qui a changé", async () => {
    const again = await body(send("POST", "/workshop/cpr/import", { entries: pack }, bob));
    expect(statuses(again)).toEqual(["unchanged", "unchanged"]);

    const changed = [pack[0], { ...pack[1], data: { location: "body", sp: 9 } }];
    const result = await body(send("POST", "/workshop/cpr/import", { entries: changed }, bob));
    expect(statuses(result)).toEqual(["unchanged", "updated"]);
    const armor = await body(get(`/workshop/cpr/entries/${result.report[1].id}`, bob));
    expect(armor.entry).toMatchObject({ currentRevision: 2, data: { sp: 9 } });
  });

  it("refuse tout le pack si une entrée est invalide ou en double", async () => {
    const broken = [
      { ...pack[0], name: { en: "Nouvelle lame" } },
      { ...pack[1], data: { location: "pieds", sp: 1 } },
      { ...pack[1], name: { en: "nouvelle LAME" }, type: "weapon", data: pack[0]!.data },
    ];
    const response = await send("POST", "/workshop/cpr/import", { entries: broken }, bob);
    expect(response.status).toBe(400);
    expect(statuses(await body(response))).toEqual(["created", "invalid", "invalid"]);
    const mine = await body(get("/workshop/cpr/entries?scope=mine&q=nouvelle", bob));
    expect(mine.entries).toEqual([]);
  });

  it("n'accepte que les types du workshop du système", async () => {
    const response = await send("POST", "/workshop/cpr/import", { entries: [{ ...ring }] }, bob);
    expect(response.status).toBe(400);
    expect((await body(response)).report[0].status).toBe("invalid");
  });
  it("importe des modèles de PNJ, en Cyberpunk RED comme en Avatar", async () => {
    const stats = {
      int: 4,
      ref: 5,
      dex: 5,
      tech: 3,
      cool: 4,
      will: 4,
      luck: 2,
      move: 5,
      body: 5,
      emp: 3,
    };
    const cpr = await body(
      send(
        "POST",
        "/workshop/cpr/import",
        {
          entries: [
            {
              type: "npc",
              name: { en: "Garde du corps de pack" },
              data: { stats, hitPoints: 35, armor: { body: 11 } },
            },
          ],
        },
        bob,
      ),
    );
    expect(statuses(cpr)).toEqual(["created"]);
    const avatar = await body(
      send(
        "POST",
        "/workshop/avatar/import",
        {
          entries: [
            {
              type: "npc",
              name: { en: "Pirate de pack" },
              data: { rank: "minor", fatigue: 3, conditions: ["afraid", "Ivre"] },
            },
          ],
        },
        bob,
      ),
    );
    expect(statuses(avatar)).toEqual(["created"]);
  });
});

describe("Avatar Legends", () => {
  it("crée un personnage et accepte un livret dans le workshop", async () => {
    const created = await send("POST", "/characters", { systemId: "avatar" }, alice);
    expect(created.status).toBe(201);
    const playbook = {
      type: "playbook",
      name: { en: "Livret maison", fr: "Livret maison" },
      tags: [],
      visibility: "published",
      data: {
        stats: { creativity: 0, focus: 1, harmony: 0, passion: 0 },
        principles: [{ en: "Ordre" }, { en: "Chaos" }],
        feature: { name: { en: "Serment" } },
      },
    };
    const response = await send("POST", "/workshop/avatar/entries", playbook, alice);
    expect(response.status).toBe(201);
    expect((await body(response)).entry.id).toMatch(/^playbook:livret-maison-[0-9a-f]{6}$/);
    // Un livret sans ses deux principes est refusé.
    const broken = { ...playbook, data: { ...playbook.data, principles: [{ en: "Seul" }] } };
    expect((await send("POST", "/workshop/avatar/entries", broken, alice)).status).toBe(400);
  });

  it("accepte un modèle de PNJ, avec des états du jeu ou inventés", async () => {
    const npc = {
      type: "npc",
      name: { en: "Capitaine de la garde" },
      tags: [],
      data: {
        rank: "major",
        principle: "Devoir",
        fatigue: 5,
        conditions: ["angry", "afraid", "Humilié"],
        techniques: [{ name: "Mur de lances", description: "Repousse un ennemi." }],
      },
    };
    const response = await send("POST", "/workshop/avatar/entries", npc, alice);
    expect(response.status).toBe(201);
    const { id } = (await body(response)).entry;
    const saved = await body(get(`/workshop/avatar/entries/${id}`, alice));
    expect(saved.entry.data).toMatchObject({ rank: "major", balance: 0 });
    expect(saved.entry.data.conditions).toEqual(["angry", "afraid", "Humilié"]);
    // Un état vide n'en est pas un.
    const blank = { ...npc, data: { ...npc.data, conditions: [" "] } };
    expect((await send("POST", "/workshop/avatar/entries", blank, alice)).status).toBe(400);
  });
});
