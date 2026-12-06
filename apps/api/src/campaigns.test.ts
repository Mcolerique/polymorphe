/**
 * Campagnes : le MJ crée une table et partage son lien, les joueurs y
 * inscrivent leurs personnages, le MJ lit leurs fiches sans pouvoir les modifier.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "./app.ts";
import { openDatabase, type DatabaseHandle } from "./database.ts";

let database: DatabaseHandle;
let app: ReturnType<typeof createApp>;
/** Sessions : la MJ, deux joueurs, et quelqu'un qui n'est pas à la table. */
let gm = "";
let alice = "";
let bob = "";
let stranger = "";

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

/** Crée un personnage et renvoie son identifiant. */
async function createCharacter(cookie: string, systemId: string): Promise<string> {
  const { character } = await body(send("POST", "/characters", { systemId }, cookie));
  return character.id;
}

beforeAll(async () => {
  database = await openDatabase();
  app = createApp(database.db);
  gm = cookieOf(
    await send("POST", "/auth/setup", { username: "Meneuse", password: "un-secret-solide" }, ""),
  );
  alice = await register("alice");
  bob = await register("bob");
  stranger = await register("passant");
});

afterAll(() => database.close());

describe("campagnes", () => {
  let id = "";
  let code = "";
  let hero = "";
  let cyber = "";
  let bobHero = "";

  it("se créent pour un système connu", async () => {
    expect((await send("POST", "/campaigns", { name: "x", systemId: "inconnu" }, gm)).status).toBe(
      400,
    );
    expect((await send("POST", "/campaigns", { name: " ", systemId: "dnd5e" }, gm)).status).toBe(
      400,
    );
    const response = await send(
      "POST",
      "/campaigns",
      { name: "La Côte des Épées", systemId: "dnd5e" },
      gm,
    );
    expect(response.status).toBe(201);
    id = (await body(response)).campaign.id;

    const { campaign, characters } = await body(get(`/campaigns/${id}`, gm));
    expect(campaign).toMatchObject({ name: "La Côte des Épées", gm: true, gmName: "Meneuse" });
    expect(campaign.joinCode).toMatch(/^[\w-]{12}$/);
    expect(characters).toEqual([]);
    code = campaign.joinCode;
  });

  it("restent invisibles de qui n'est pas à la table", async () => {
    expect((await get(`/campaigns/${id}`, alice)).status).toBe(404);
    expect((await body(get("/campaigns", alice))).campaigns).toEqual([]);
    expect((await send("PATCH", `/campaigns/${id}`, { name: "Volée" }, alice)).status).toBe(404);
    expect((await send("DELETE", `/campaigns/${id}`, undefined, alice)).status).toBe(404);
  });

  it("se rejoignent avec le lien, avec ses personnages du bon système", async () => {
    hero = await createCharacter(alice, "dnd5e");
    cyber = await createCharacter(alice, "cpr");
    bobHero = await createCharacter(bob, "dnd5e");

    const preview = await body(get(`/campaigns/join/${code}`, alice));
    expect(preview.campaign).toEqual({
      id,
      name: "La Côte des Épées",
      systemId: "dnd5e",
      gmName: "Meneuse",
      gm: false,
    });
    expect((await get("/campaigns/join/inconnu", alice)).status).toBe(404);

    // Pas d'autre système, pas le personnage d'un autre.
    const wrong = await send("POST", `/campaigns/join/${code}`, { characterIds: [cyber] }, alice);
    expect(wrong.status).toBe(400);
    expect(
      (await send("POST", `/campaigns/join/${code}`, { characterIds: [bobHero] }, alice)).status,
    ).toBe(404);

    expect(
      (await send("POST", `/campaigns/join/${code}`, { characterIds: [hero] }, alice)).status,
    ).toBe(200);
    // Rejoindre deux fois ne double pas le personnage.
    await send("POST", `/campaigns/join/${code}`, { characterIds: [hero] }, alice);
    await send("POST", `/campaigns/join/${code}`, { characterIds: [bobHero] }, bob);

    const { campaigns } = await body(get("/campaigns", alice));
    expect(campaigns).toMatchObject([{ id, gm: false, gmName: "Meneuse", characterCount: 2 }]);
  });

  it("montrent la table aux joueurs, mais le lien au seul MJ", async () => {
    const { campaign, characters } = await body(get(`/campaigns/${id}`, alice));
    expect(campaign).toMatchObject({ gm: false, joinCode: null });
    expect(characters.map((c: { id: string; mine: boolean }) => [c.id, c.mine])).toEqual([
      [hero, true],
      [bobHero, false],
    ]);
    expect(characters[1].ownerName).toBe("bob");
  });

  it("donnent au MJ les fiches de sa table, et à lui seul", async () => {
    const response = await get(`/campaigns/${id}/characters/${hero}`, gm);
    expect(response.status).toBe(200);
    const { character } = await body(response);
    expect(character).toMatchObject({ id: hero, systemId: "dnd5e" });
    expect(character.data).toBeDefined();
    expect(character.ownerId).toBeUndefined();

    expect((await get(`/campaigns/${id}/characters/${bobHero}`, alice)).status).toBe(403);
    expect((await get(`/campaigns/${id}/characters/${cyber}`, gm)).status).toBe(404);
    // Le MJ ne passe pas par les routes des personnages : la fiche reste au joueur.
    expect((await get(`/characters/${hero}`, gm)).status).toBe(404);
    expect((await send("PUT", `/characters/${hero}`, { revision: 1, data: {} }, gm)).status).toBe(
      404,
    );
  });

  it("résolvent le contenu privé d'un joueur avec ses droits", async () => {
    const { entry } = await body(
      send(
        "POST",
        "/workshop/dnd5e/entries",
        {
          type: "item",
          name: { en: "Secret blade", fr: "Lame secrète" },
          tags: [],
          data: { kind: "gear", weight: 1 },
        },
        alice,
      ),
    );
    const refs = [{ id: entry.id, revision: 1 }];
    // Directement, le MJ ne voit pas ce contenu privé…
    expect(
      (await body(send("POST", "/systems/dnd5e/content/resolve", { refs }, gm))).entries,
    ).toEqual([]);
    // … mais pour la fiche d'Alice à sa table, si.
    const resolved = await body(
      send("POST", `/campaigns/${id}/characters/${hero}/content/resolve`, { refs }, gm),
    );
    expect(resolved.entries.map((e: { id: string }) => e.id)).toEqual([entry.id]);
    // Pour la fiche de Bob, non : seuls les droits de son joueur comptent.
    const forBob = await body(
      send("POST", `/campaigns/${id}/characters/${bobHero}/content/resolve`, { refs }, gm),
    );
    expect(forBob.entries).toEqual([]);
    expect(
      (await send("POST", `/campaigns/${id}/characters/${hero}/content/resolve`, { refs }, alice))
        .status,
    ).toBe(403);
  });

  it("changent de lien : l'ancien ne sert plus", async () => {
    expect((await send("POST", `/campaigns/${id}/code`, undefined, alice)).status).toBe(404);
    const { joinCode } = await body(send("POST", `/campaigns/${id}/code`, undefined, gm));
    expect(joinCode).not.toBe(code);
    expect((await get(`/campaigns/join/${code}`, stranger)).status).toBe(404);
    expect((await get(`/campaigns/join/${joinCode}`, stranger)).status).toBe(200);
  });

  it("se renomment par le MJ", async () => {
    expect((await send("PATCH", `/campaigns/${id}`, { name: "Les Royaumes" }, gm)).status).toBe(
      200,
    );
    expect((await body(get(`/campaigns/${id}`, alice))).campaign.name).toBe("Les Royaumes");
  });

  it("laissent un joueur retirer son personnage, et le MJ n'importe lequel", async () => {
    expect(
      (await send("DELETE", `/campaigns/${id}/characters/${bobHero}`, undefined, alice)).status,
    ).toBe(403);
    expect(
      (await send("DELETE", `/campaigns/${id}/characters/${hero}`, undefined, alice)).status,
    ).toBe(200);
    // Alice n'a plus de personnage à la table : elle ne la voit plus.
    expect((await get(`/campaigns/${id}`, alice)).status).toBe(404);
    expect(
      (await send("DELETE", `/campaigns/${id}/characters/${bobHero}`, undefined, gm)).status,
    ).toBe(200);
    expect((await body(get(`/campaigns/${id}`, gm))).characters).toEqual([]);
    // Les personnages eux-mêmes sont intacts.
    expect((await get(`/characters/${hero}`, alice)).status).toBe(200);
  });

  it("se suppriment par le MJ, sans toucher aux personnages", async () => {
    const { joinCode } = (await body(get(`/campaigns/${id}`, gm))).campaign;
    await send("POST", `/campaigns/join/${joinCode}`, { characterIds: [bobHero] }, bob);
    expect((await send("DELETE", `/campaigns/${id}`, undefined, gm)).status).toBe(200);
    expect((await get(`/campaigns/${id}`, gm)).status).toBe(404);
    expect((await body(get("/campaigns", bob))).campaigns).toEqual([]);
    expect((await get(`/characters/${bobHero}`, bob)).status).toBe(200);
  });

  it("disparaissent de la table quand le personnage est supprimé", async () => {
    const { campaign } = await body(
      send("POST", "/campaigns", { name: "Une autre table", systemId: "dnd5e" }, gm),
    );
    const { joinCode } = (await body(get(`/campaigns/${campaign.id}`, gm))).campaign;
    await send("POST", `/campaigns/join/${joinCode}`, { characterIds: [bobHero] }, bob);
    expect((await send("DELETE", `/characters/${bobHero}`, undefined, bob)).status).toBe(200);
    expect((await body(get(`/campaigns/${campaign.id}`, gm))).characters).toEqual([]);
  });
});
