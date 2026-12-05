import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Dnd5eCharacter } from "@polymorphe/dnd5e";
import { createApp, HISTORY_LIMIT } from "./app.ts";
import { syncSystemContent } from "./content.ts";
import { openDatabase, type DatabaseHandle } from "./database.ts";
import { systems } from "./systems.ts";

// Chaque fichier de test a sa propre base PGlite en mémoire, avec le vrai
// schéma et le vrai contenu : aucun service externe à lancer.
let database: DatabaseHandle;
let app: ReturnType<typeof createApp>;

beforeAll(async () => {
  database = await openDatabase();
  for (const system of systems.values()) {
    await syncSystemContent(database.db, system.id, system.loadContent());
  }
  app = createApp(database.db);
  // Toutes les routes testées ici demandent une session : on configure le
  // premier compte et on garde son cookie.
  const response = await app.request("/auth/setup", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      name: "Admin",
      email: "admin@example.test",
      password: "mot-de-passe-solide",
    }),
  });
  cookie = response.headers.get("set-cookie")?.split(";")[0] ?? "";
});

/** Cookie de session du compte de test. */
let cookie = "";

/** Appelle l'API avec la session du compte de test. */
function request(path: string, init: RequestInit = {}) {
  return app.request(path, { ...init, headers: { ...init.headers, cookie } });
}

afterAll(() => database.close());

type Character = { id: string; name: string; revision: number; data: Dnd5eCharacter };

/**
 * Lit le corps JSON d'une réponse. Les tests vérifient eux-mêmes la forme de
 * ce qu'ils reçoivent, d'où le type libre.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function body(response: Response | Promise<Response>): Promise<any> {
  return (await response).json();
}

/** Appelle l'API avec un corps JSON. */
function send(method: string, path: string, body?: unknown) {
  return request(path, {
    method,
    headers: { "content-type": "application/json" },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}

/** Crée un personnage D&D 5e vierge. */
async function createCharacter(): Promise<Character> {
  const response = await send("POST", "/characters", { systemId: "dnd5e" });
  expect(response.status).toBe(201);
  return (await body(response)).character;
}

describe("santé", () => {
  it("répond à la sonde de vie", async () => {
    const response = await request("/health");
    expect(await body(response)).toEqual({ status: "ok" });
  });
});

describe("contenu", () => {
  it("sert tout le SRD", async () => {
    const response = await request("/systems/dnd5e/content");
    expect(response.status).toBe(200);
    const { entries } = await body(response);
    expect(entries).toHaveLength(1291);
    expect(entries.find((entry: { id: string }) => entry.id === "spell:fireball")).toMatchObject({
      type: "spell",
      revision: 1,
      name: { en: "Fireball", fr: "Boule de feu" },
      data: { level: 3 },
    });
  });

  it("laisse de côté les types exclus", async () => {
    const { entries } = await body(request("/systems/dnd5e/content?exclude=monster,spell"));
    const types = new Set(entries.map((entry: { type: string }) => entry.type));
    expect(types.has("monster")).toBe(false);
    expect(types.has("spell")).toBe(false);
    expect(types.has("class")).toBe(true);
  });

  it("filtre par type", async () => {
    const response = await request("/systems/dnd5e/content?type=class");
    const { entries } = await body(response);
    expect(entries).toHaveLength(12);
  });

  it("n'écrit rien quand le contenu est déjà à jour", async () => {
    const system = systems.get("dnd5e")!;
    expect(await syncSystemContent(database.db, system.id, system.loadContent())).toBe(false);
    // Un contenu différent est écrit, puis le contenu d'origine remis en place.
    const [first, ...rest] = system.loadContent();
    const changed = [{ ...first!, name: { en: "Changed" } }, ...rest];
    expect(await syncSystemContent(database.db, system.id, changed)).toBe(true);
    expect(await syncSystemContent(database.db, system.id, system.loadContent())).toBe(true);
    const { entries } = await body(request("/systems/dnd5e/content"));
    expect(entries).toHaveLength(1291);
  });

  it("refuse un système inconnu", async () => {
    expect((await request("/systems/inconnu/content")).status).toBe(404);
  });
});

describe("personnages", () => {
  it("crée, lit, liste et supprime un personnage", async () => {
    const created = await createCharacter();
    expect(created.revision).toBe(1);
    expect(created.data.abilities.str).toBe(10);

    const read = await body(request(`/characters/${created.id}`));
    expect(read.character).toEqual(created);

    const list = await body(request("/characters"));
    expect(list.characters.map((character: Character) => character.id)).toContain(created.id);
    // La liste ne transporte pas les documents complets, seulement le portrait.
    expect(list.characters[0]).not.toHaveProperty("data");
    expect(list.characters[0]).toHaveProperty("portrait", null);

    expect((await send("DELETE", `/characters/${created.id}`)).status).toBe(200);
    expect((await request(`/characters/${created.id}`)).status).toBe(404);
    expect((await send("DELETE", `/characters/${created.id}`)).status).toBe(404);
  });

  it("crée un personnage déjà rempli par l'assistant, s'il est valide", async () => {
    const blank = await createCharacter();
    const data = structuredClone(blank.data);
    data.identity.name = "Fun";
    data.abilities.cha = 16;
    const response = await send("POST", "/characters", { systemId: "dnd5e", data });
    expect(response.status).toBe(201);
    const { character } = await body(response);
    expect(character.name).toBe("Fun");
    expect(character.data.abilities.cha).toBe(16);
    // Un personnage qui ne respecte pas le schéma est refusé.
    const broken = { ...data, abilities: { ...data.abilities, cha: 99 } };
    const refused = await send("POST", "/characters", { systemId: "dnd5e", data: broken });
    expect(refused.status).toBe(400);
    expect((await body(refused)).error.code).toBe("invalid-character");
  });

  it("importe un personnage d'un fichier, sauf d'une version plus récente", async () => {
    const exported = await createCharacter();
    const copy = await send("POST", "/characters", { systemId: "dnd5e", data: exported.data });
    expect(copy.status).toBe(201);
    // La copie est un nouveau personnage.
    expect((await body(copy)).character.id).not.toBe(exported.id);
    // Un document d'une version que ce serveur ne connaît pas encore.
    const newer = await send("POST", "/characters", {
      systemId: "dnd5e",
      data: { ...exported.data, schemaVersion: exported.data.schemaVersion + 1 },
    });
    expect(newer.status).toBe(400);
    expect((await body(newer)).error.code).toBe("too-new");
  });

  it("sauvegarde et incrémente la révision", async () => {
    const created = await createCharacter();
    const data = structuredClone(created.data);
    data.identity.name = "Fun";
    data.abilities.cha = 18;

    const response = await send("PUT", `/characters/${created.id}`, { revision: 1, data });
    expect(response.status).toBe(200);
    const { character } = await body(response);
    expect(character).toMatchObject({ revision: 2, name: "Fun" });
    expect(character.data.abilities.cha).toBe(18);
  });

  it("garde un portrait intégré, mais refuse une image externe", async () => {
    const created = await createCharacter();
    const data = structuredClone(created.data);
    data.identity.portrait = "data:image/jpeg;base64,/9j/4AAQ";
    const saved = await send("PUT", `/characters/${created.id}`, { revision: 1, data });
    expect(saved.status).toBe(200);
    expect((await body(saved)).character.data.identity.portrait).toBe(data.identity.portrait);
    data.identity.portrait = "https://example.test/chat.jpg";
    const refused = await send("PUT", `/characters/${created.id}`, { revision: 2, data });
    expect(refused.status).toBe(400);
  });

  it("refuse une sauvegarde partie d'une révision périmée", async () => {
    const created = await createCharacter();
    const first = structuredClone(created.data);
    first.identity.name = "Onglet A";
    expect(
      (await send("PUT", `/characters/${created.id}`, { revision: 1, data: first })).status,
    ).toBe(200);

    // Un second onglet, resté sur la révision 1, tente d'écraser le premier.
    const second = structuredClone(created.data);
    second.identity.name = "Onglet B";
    const response = await send("PUT", `/characters/${created.id}`, { revision: 1, data: second });
    expect(response.status).toBe(409);
    const conflict = await body(response);
    expect(conflict.error.code).toBe("conflict");
    // La réponse donne l'état actuel, pour proposer de recharger.
    expect(conflict.character).toMatchObject({ revision: 2, name: "Onglet A" });
  });

  it("refuse un personnage qui ne respecte pas le schéma du système", async () => {
    const created = await createCharacter();
    const data = { ...created.data, abilities: { ...created.data.abilities, str: 99 } };
    const response = await send("PUT", `/characters/${created.id}`, { revision: 1, data });
    expect(response.status).toBe(400);
    expect((await body(response)).error.code).toBe("invalid-character");
    // Rien n'a été écrit.
    const read = await body(request(`/characters/${created.id}`));
    expect(read.character.revision).toBe(1);
  });

  it("refuse un identifiant mal formé ou inconnu", async () => {
    expect((await request("/characters/pas-un-uuid")).status).toBe(400);
    expect((await request("/characters/00000000-0000-4000-8000-00000000dead")).status).toBe(404);
    expect((await send("POST", "/characters", { systemId: "inconnu" })).status).toBe(400);
  });
});

describe("sauvegardes d'un personnage", () => {
  /** Sauvegarde le personnage avec un nouveau nom et renvoie la nouvelle révision. */
  async function rename(character: Character, name: string): Promise<Character> {
    const data = structuredClone(character.data);
    data.identity.name = name;
    const response = await send("PUT", `/characters/${character.id}`, {
      revision: character.revision,
      data,
    });
    return (await body(response)).character;
  }

  it("restaure une ancienne sauvegarde comme nouvelle version", async () => {
    let character = await createCharacter();
    character = await rename(character, "Premier nom");
    character = await rename(character, "Second nom");
    expect(character.revision).toBe(3);

    const response = await send("POST", `/characters/${character.id}/history/2/restore`);
    expect(response.status).toBe(200);
    const restored = (await body(response)).character;
    expect(restored.revision).toBe(4);
    expect(restored.data.identity.name).toBe("Premier nom");
    expect(restored.name).toBe("Premier nom");

    const { history } = await body(request(`/characters/${character.id}/history`));
    expect(history.map((entry: { revision: number }) => entry.revision)).toEqual([4, 3, 2, 1]);
    expect((await send("POST", `/characters/${character.id}/history/99/restore`)).status).toBe(404);
  });

  it("ne garde que les dernières sauvegardes", async () => {
    let character = await createCharacter();
    for (let index = 0; index < HISTORY_LIMIT + 5; index++) {
      character = await rename(character, `Nom ${index}`);
    }
    const { history } = await body(request(`/characters/${character.id}/history`));
    expect(history).toHaveLength(HISTORY_LIMIT);
    expect(history[0].revision).toBe(character.revision);
  });
});
