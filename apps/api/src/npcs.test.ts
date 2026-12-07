/**
 * PNJ de campagne : le MJ les ajoute depuis un modèle ou les saisit, suit leur
 * état, les copie dans une autre campagne. Les joueurs ne les voient jamais.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "./app.ts";
import { syncSystemContent } from "./content.ts";
import { openDatabase, type DatabaseHandle } from "./database.ts";
import { numberedNames } from "./npcRoutes.ts";
import { systems } from "./systems.ts";

let database: DatabaseHandle;
let app: ReturnType<typeof createApp>;
/** Sessions : la MJ et un joueur de sa table. */
let gm = "";
let player = "";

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

/** Crée une campagne de la MJ et renvoie son identifiant. */
async function createCampaign(systemId: string): Promise<string> {
  const { campaign } = await body(
    send("POST", "/campaigns", { name: `Table ${systemId}`, systemId }, gm),
  );
  return campaign.id;
}

beforeAll(async () => {
  database = await openDatabase();
  app = createApp(database.db);
  // Le SRD de D&D, pour ses monstres.
  const dnd5e = systems.get("dnd5e")!;
  await syncSystemContent(database.db, dnd5e.id, dnd5e.loadContent());
  gm = cookieOf(
    await send("POST", "/auth/setup", { username: "Meneuse", password: "un-secret-solide" }, ""),
  );
  player = cookieOf(
    await send("POST", "/auth/register", { username: "joueur", password: "un-secret-solide" }, ""),
  );
});

afterAll(() => database.close());

describe("numérotation des exemplaires", () => {
  it("garde le nom d'un exemplaire seul, numérote les suivants", () => {
    expect(numberedNames("Gobelin", 1, [])).toEqual(["Gobelin"]);
    expect(numberedNames("Gobelin", 2, [])).toEqual(["Gobelin 1", "Gobelin 2"]);
    expect(numberedNames("Gobelin", 1, ["Gobelin"])).toEqual(["Gobelin 2"]);
    expect(numberedNames("Gobelin", 2, ["Gobelin 1", "Gobelin 3", "Gobelours 1"])).toEqual([
      "Gobelin 4",
      "Gobelin 5",
    ]);
    // Les caractères spéciaux du nom ne perturbent pas la recherche des numéros.
    expect(numberedNames("Garde (ville)", 1, ["Garde (ville) 2"])).toEqual(["Garde (ville) 3"]);
  });
});

describe("PNJ de campagne", () => {
  let dnd = "";
  let other = "";

  beforeAll(async () => {
    dnd = await createCampaign("dnd5e");
    other = await createCampaign("dnd5e");
    // Le joueur rejoint la table avec un personnage.
    const { character } = await body(send("POST", "/characters", { systemId: "dnd5e" }, player));
    const { campaign } = await body(get(`/campaigns/${dnd}`, gm));
    await send(
      "POST",
      `/campaigns/join/${campaign.joinCode}`,
      { characterIds: [character.id] },
      player,
    );
  });

  it("s'ajoutent depuis un monstre du SRD, numérotés, avec tous leurs PV", async () => {
    const response = await send(
      "POST",
      `/campaigns/${dnd}/npcs`,
      { from: { id: "monster:goblin" }, count: 2 },
      gm,
    );
    expect(response.status).toBe(201);
    expect((await body(response)).npcs.map((npc: { name: string }) => npc.name)).toEqual([
      "Gobelin 1",
      "Gobelin 2",
    ]);
    const { npcs } = await body(get(`/campaigns/${dnd}/npcs`, gm));
    expect(npcs).toHaveLength(2);
    expect(npcs[0]).toMatchObject({
      sourceId: "monster:goblin",
      sourceRevision: 1,
      state: { hp: 7, tempHp: 0, conditions: [] },
      defeated: false,
    });
    expect(npcs[0].data.hitPoints.average).toBe(7);

    // Un troisième reprend la numérotation.
    const { npcs: third } = await body(
      send("POST", `/campaigns/${dnd}/npcs`, { from: { id: "monster:goblin" } }, gm),
    );
    expect(third[0].name).toBe("Gobelin 3");
  });

  it("refusent un modèle inconnu ou d'un autre type", async () => {
    expect(
      (await send("POST", `/campaigns/${dnd}/npcs`, { from: { id: "monster:inconnu" } }, gm))
        .status,
    ).toBe(404);
    expect(
      (await send("POST", `/campaigns/${dnd}/npcs`, { from: { id: "spell:fireball" } }, gm)).status,
    ).toBe(404);
    // Ni modèle ni bloc.
    expect((await send("POST", `/campaigns/${dnd}/npcs`, { name: "Rien" }, gm)).status).toBe(400);
  });

  it("se saisissent pour la campagne, sans modèle", async () => {
    const { npcs: monsters } = await body(get(`/campaigns/${dnd}/npcs`, gm));
    const data = { ...monsters[0].data, hitPoints: { average: 40 } };
    const response = await send(
      "POST",
      `/campaigns/${dnd}/npcs`,
      { name: "Capitaine Vorn", data },
      gm,
    );
    expect(response.status).toBe(201);
    const { npcs } = await body(get(`/campaigns/${dnd}/npcs`, gm));
    const captain = npcs.find((npc: { name: string }) => npc.name === "Capitaine Vorn");
    expect(captain).toMatchObject({ sourceId: null, state: { hp: 40 } });
    // Un bloc invalide est refusé.
    const invalid = await send(
      "POST",
      `/campaigns/${dnd}/npcs`,
      { name: "Raté", data: { ...data, hitPoints: { average: -1 } } },
      gm,
    );
    expect(invalid.status).toBe(400);
    expect((await body(invalid)).issues.length).toBeGreaterThan(0);
  });

  it("gardent leur état en partie, leurs notes, et peuvent être vaincus", async () => {
    const { npcs } = await body(get(`/campaigns/${dnd}/npcs`, gm));
    const goblin = npcs[0];
    const response = await send(
      "PATCH",
      `/campaigns/${dnd}/npcs/${goblin.id}`,
      {
        state: { hp: 2, tempHp: 0, conditions: ["poisoned", "Terrorisé"] },
        notes: "Garde la porte nord.",
        defeated: true,
      },
      gm,
    );
    expect(response.status).toBe(200);
    expect((await body(response)).npc).toMatchObject({
      state: { hp: 2, conditions: ["poisoned", "Terrorisé"] },
      notes: "Garde la porte nord.",
      defeated: true,
    });
    // Un état invalide est refusé.
    expect(
      (await send("PATCH", `/campaigns/${dnd}/npcs/${goblin.id}`, { state: { hp: -3 } }, gm))
        .status,
    ).toBe(400);
  });

  it("ne sont visibles que du MJ", async () => {
    const { npcs } = await body(get(`/campaigns/${dnd}/npcs`, gm));
    expect((await get(`/campaigns/${dnd}/npcs`, player)).status).toBe(404);
    expect(
      (await send("PATCH", `/campaigns/${dnd}/npcs/${npcs[0].id}`, { defeated: false }, player))
        .status,
    ).toBe(404);
    expect(
      (await send("POST", `/campaigns/${dnd}/npcs`, { from: { id: "monster:goblin" } }, player))
        .status,
    ).toBe(404);
    // La page de la campagne ne dit rien des PNJ au joueur.
    expect(JSON.stringify(await body(get(`/campaigns/${dnd}`, player)))).not.toContain("Gobelin");
  });

  it("se copient dans une autre campagne du même jeu, avec leur propre état", async () => {
    const { npcs } = await body(get(`/campaigns/${dnd}/npcs`, gm));
    const goblin = npcs[0];
    const response = await send(
      "POST",
      `/campaigns/${dnd}/npcs/${goblin.id}/copy`,
      { campaignId: other },
      gm,
    );
    expect(response.status).toBe(201);
    const { npcs: copies } = await body(get(`/campaigns/${other}/npcs`, gm));
    expect(copies).toHaveLength(1);
    expect(copies[0]).toMatchObject({ name: goblin.name, state: goblin.state });
    // La copie vit sa vie : soignée, l'original ne bouge pas.
    await send(
      "PATCH",
      `/campaigns/${other}/npcs/${copies[0].id}`,
      { state: { ...goblin.state, hp: 7 } },
      gm,
    );
    const { npcs: after } = await body(get(`/campaigns/${dnd}/npcs`, gm));
    expect(after[0].state.hp).toBe(2);

    // Pas vers une campagne d'un autre jeu.
    const cpr = await createCampaign("cpr");
    expect(
      (await send("POST", `/campaigns/${dnd}/npcs/${goblin.id}/copy`, { campaignId: cpr }, gm))
        .status,
    ).toBe(400);
  });

  it("se retirent de la campagne", async () => {
    const { npcs } = await body(get(`/campaigns/${dnd}/npcs`, gm));
    expect(
      (await send("DELETE", `/campaigns/${dnd}/npcs/${npcs[0].id}`, undefined, gm)).status,
    ).toBe(200);
    const { npcs: after } = await body(get(`/campaigns/${dnd}/npcs`, gm));
    expect(after).toHaveLength(npcs.length - 1);
    expect(
      (await send("DELETE", `/campaigns/${dnd}/npcs/${npcs[0].id}`, undefined, gm)).status,
    ).toBe(404);
  });

  it("suivent l'état propre à Cyberpunk RED et à Avatar", async () => {
    const cpr = await createCampaign("cpr");
    const cprData = {
      stats: Object.fromEntries(
        ["int", "ref", "dex", "tech", "cool", "will", "luck", "move", "body", "emp"].map((stat) => [
          stat,
          5,
        ]),
      ),
      hitPoints: 35,
      armor: { head: 7, body: 11 },
    };
    await send("POST", `/campaigns/${cpr}/npcs`, { name: "Garde", data: cprData, count: 2 }, gm);
    const { npcs: guards } = await body(get(`/campaigns/${cpr}/npcs`, gm));
    expect(guards.map((npc: { name: string }) => npc.name)).toEqual(["Garde 1", "Garde 2"]);
    expect(guards[0].state).toEqual({ hp: 35, sp: { head: 7, body: 11 } });

    const avatar = await createCampaign("avatar");
    await send(
      "POST",
      `/campaigns/${avatar}/npcs`,
      {
        name: "Capitaine",
        data: { rank: "major", fatigue: 5, balance: 1, conditions: ["angry", "Humilié"] },
      },
      gm,
    );
    const { npcs: captains } = await body(get(`/campaigns/${avatar}/npcs`, gm));
    expect(captains[0].state).toEqual({ fatigue: 0, conditions: [], balance: 1 });
    const marked = await send(
      "PATCH",
      `/campaigns/${avatar}/npcs/${captains[0].id}`,
      { state: { fatigue: 3, conditions: ["Humilié"], balance: -2 } },
      gm,
    );
    expect(marked.status).toBe(200);
    // L'équilibre ne sort pas de −3 à +3.
    expect(
      (
        await send(
          "PATCH",
          `/campaigns/${avatar}/npcs/${captains[0].id}`,
          { state: { fatigue: 3, conditions: [], balance: 5 } },
          gm,
        )
      ).status,
    ).toBe(400);
  });

  it("disparaissent avec leur campagne", async () => {
    const doomed = await createCampaign("dnd5e");
    await send("POST", `/campaigns/${doomed}/npcs`, { from: { id: "monster:goblin" } }, gm);
    await send("DELETE", `/campaigns/${doomed}`, undefined, gm);
    expect((await get(`/campaigns/${doomed}/npcs`, gm)).status).toBe(404);
  });
});
