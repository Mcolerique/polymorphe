import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "./app.ts";
import { hashPassword, isRateLimited, recordFailure, verifyPassword } from "./auth.ts";
import { openDatabase, type DatabaseHandle } from "./database.ts";

let database: DatabaseHandle;
let app: ReturnType<typeof createApp>;

beforeAll(async () => {
  database = await openDatabase();
  app = createApp(database.db);
});

afterAll(() => database.close());

/** Lit le corps JSON d'une réponse, au type libre : les tests en vérifient la forme. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function body(response: Response | Promise<Response>): Promise<any> {
  return (await response).json();
}

/** Envoie du JSON, avec un cookie de session éventuel. */
function send(method: string, path: string, data?: unknown, cookie = "", headers = {}) {
  return app.request(path, {
    method,
    headers: { "content-type": "application/json", cookie, ...headers },
    ...(data === undefined ? {} : { body: JSON.stringify(data) }),
  });
}

/** Extrait le cookie de session posé par une réponse. */
function cookieOf(response: Response): string {
  return response.headers.get("set-cookie")?.split(";")[0] ?? "";
}

const ADMIN = { username: "Admin", email: "Admin@Example.test", password: "mot-de-passe-solide" };
let admin = "";

describe("mots de passe", () => {
  it("vérifie un mot de passe contre son empreinte", async () => {
    const stored = await hashPassword("correct horse battery");
    expect(stored).not.toContain("correct");
    expect(await verifyPassword("correct horse battery", stored)).toBe(true);
    expect(await verifyPassword("mauvais", stored)).toBe(false);
    expect(await verifyPassword("x", "format-inconnu")).toBe(false);
  });

  it("limite les tentatives par clé", () => {
    const key = `test:${Math.random()}`;
    for (let index = 0; index < 5; index++) recordFailure(key);
    expect(isRateLimited(key)).toBe(true);
    expect(isRateLimited(`${key}:autre`)).toBe(false);
  });
});

describe("premier lancement", () => {
  it("demande la configuration du premier compte, sans session", async () => {
    expect(await body(app.request("/auth/status"))).toEqual({ user: null, setupRequired: true });
    expect((await app.request("/characters")).status).toBe(401);
    expect((await app.request("/systems/dnd5e/content")).status).toBe(401);
  });

  it("refuse un mot de passe trop court", async () => {
    const response = await send("POST", "/auth/setup", { ...ADMIN, password: "court" });
    expect(response.status).toBe(400);
    expect((await body(response)).error.message).toContain("10 caractères");
  });

  it("configure l'admin, qui garde les personnages du compte d'origine", async () => {
    const response = await send("POST", "/auth/setup", ADMIN);
    expect(response.status).toBe(200);
    admin = cookieOf(response);
    expect(response.headers.get("set-cookie")).toMatch(/HttpOnly/i);

    const status = await body(app.request("/auth/status", { headers: { cookie: admin } }));
    expect(status).toEqual({
      setupRequired: false,
      user: expect.objectContaining({
        name: "Admin",
        username: "admin",
        email: "admin@example.test",
        role: "admin",
      }),
    });
    expect((await app.request("/characters", { headers: { cookie: admin } })).status).toBe(200);
  });

  it("ne se configure qu'une fois", async () => {
    expect((await send("POST", "/auth/setup", ADMIN)).status).toBe(409);
  });
});

describe("connexion", () => {
  it("connecte par identifiant ou par e-mail, quelle que soit la casse", async () => {
    for (const login of ["ADMIN", " admin ", "ADMIN@example.test"]) {
      const response = await send("POST", "/auth/login", { login, password: ADMIN.password });
      expect(response.status).toBe(200);
      expect(cookieOf(response)).toMatch(/^polymorphe_session=/);
    }
  });

  it("refuse un mauvais mot de passe sans dire si le compte existe", async () => {
    const wrong = await body(send("POST", "/auth/login", { login: "admin", password: "faux" }));
    const unknown = await body(
      send("POST", "/auth/login", { login: "personne", password: "faux" }),
    );
    expect(wrong.error).toEqual(unknown.error);
  });

  it("déconnecte : le cookie ne vaut plus rien", async () => {
    const login = await send("POST", "/auth/login", {
      login: ADMIN.username,
      password: ADMIN.password,
    });
    const session = cookieOf(login);
    await send("POST", "/auth/logout", undefined, session);
    expect((await app.request("/characters", { headers: { cookie: session } })).status).toBe(401);
  });

  it("refuse une modification venue d'un autre site", async () => {
    const response = await send("POST", "/characters", { systemId: "dnd5e" }, admin, {
      origin: "https://pirate.example",
      host: "polymorphe.example",
    });
    expect(response.status).toBe(403);
  });
});

describe("inscription", () => {
  let friend = "";
  const CAMILLE = { username: "Camille", password: "un-autre-secret" };

  it("est ouverte à tous, sans e-mail", async () => {
    const response = await send("POST", "/auth/register", { ...CAMILLE, email: "" });
    expect(response.status).toBe(201);
    friend = cookieOf(response);
    const status = await body(app.request("/auth/status", { headers: { cookie: friend } }));
    expect(status.user).toMatchObject({
      name: "Camille",
      username: "camille",
      email: null,
      role: "user",
    });
  });

  it("refuse un identifiant pris, quelle que soit la casse, ou mal formé", async () => {
    const taken = await send("POST", "/auth/register", { ...CAMILLE, username: "CAMILLE" });
    expect(taken.status).toBe(409);
    expect((await body(taken)).error.code).toBe("username-taken");
    for (const username of ["ab", "avec espace", "élodie", "a@b"]) {
      const response = await send("POST", "/auth/register", { ...CAMILLE, username });
      expect(response.status).toBe(400);
    }
  });

  it("refuse une adresse déjà utilisée", async () => {
    const response = await send("POST", "/auth/register", {
      username: "doublon",
      email: "ADMIN@example.test",
      password: "encore-un-secret",
    });
    expect(response.status).toBe(409);
    expect((await body(response)).error.code).toBe("email-taken");
    // Le compte refusé n'a pas été créé.
    const users = await body(app.request("/admin/users", { headers: { cookie: admin } }));
    expect(users.users.map((user: { username: string }) => user.username)).toEqual([
      "admin",
      "camille",
    ]);
  });

  it("limite les créations de comptes par adresse", async () => {
    const from = { "x-forwarded-for": "203.0.113.7" };
    const statuses = [];
    for (let index = 0; index < 6; index++) {
      const account = { username: `masse-${index}`, password: "un-secret-solide" };
      statuses.push((await send("POST", "/auth/register", account, "", from)).status);
    }
    expect(statuses).toEqual([201, 201, 201, 201, 201, 429]);
  });

  it("chacun ne voit que ses propres personnages", async () => {
    const created = await body(send("POST", "/characters", { systemId: "dnd5e" }, friend));
    const id = created.character.id;
    expect((await app.request(`/characters/${id}`, { headers: { cookie: friend } })).status).toBe(
      200,
    );
    expect((await app.request(`/characters/${id}`, { headers: { cookie: admin } })).status).toBe(
      404,
    );
  });

  it("un changement de mot de passe ferme les autres sessions", async () => {
    const other = cookieOf(await send("POST", "/auth/login", { login: "camille", ...CAMILLE }));
    const wrong = await send(
      "POST",
      "/auth/password",
      { current: "faux", next: "nouveau-secret-123" },
      friend,
    );
    expect(wrong.status).toBe(400);
    const changed = await send(
      "POST",
      "/auth/password",
      { current: "un-autre-secret", next: "nouveau-secret-123" },
      friend,
    );
    expect(changed.status).toBe(200);
    expect((await app.request("/characters", { headers: { cookie: friend } })).status).toBe(200);
    expect((await app.request("/characters", { headers: { cookie: other } })).status).toBe(401);
  });
});

describe("administration des comptes", () => {
  /** Le compte de Camille, créé par les tests d'inscription. */
  async function camille(): Promise<{
    id: string;
    resetExpiresAt: string | null;
    disabledAt: string | null;
  }> {
    const { users } = await body(app.request("/admin/users", { headers: { cookie: admin } }));
    return users.find((user: { username: string }) => user.username === "camille");
  }
  const login = (password: string) => send("POST", "/auth/login", { login: "camille", password });

  it("est réservée aux admins", async () => {
    const { id } = await camille();
    expect((await send("POST", `/admin/users/${id}/reset`)).status).toBe(403);
    expect((await send("PATCH", `/admin/users/${id}`, { disabled: true })).status).toBe(403);
  });

  it("un lien de réinitialisation change le mot de passe, une seule fois", async () => {
    const { id } = await camille();
    const session = cookieOf(await login("nouveau-secret-123"));
    const first = await body(send("POST", `/admin/users/${id}/reset`, undefined, admin));
    const created = await send("POST", `/admin/users/${id}/reset`, undefined, admin);
    expect(created.status).toBe(201);
    const { token } = await body(created);
    // Un nouveau lien remplace l'ancien, et la liste des comptes l'annonce.
    expect((await app.request(`/auth/resets/${first.token}`)).status).toBe(404);
    expect(await body(app.request(`/auth/resets/${token}`))).toEqual({ name: "Camille" });
    expect((await camille()).resetExpiresAt).not.toBeNull();

    expect((await send("POST", "/auth/reset", { token, password: "court" })).status).toBe(400);
    const reset = await send("POST", "/auth/reset", { token, password: "secret-retrouve-42" });
    expect(reset.status).toBe(200);
    // Connecté d'office ; les anciennes sessions sont fermées.
    expect(
      (await app.request("/characters", { headers: { cookie: cookieOf(reset) } })).status,
    ).toBe(200);
    expect((await app.request("/characters", { headers: { cookie: session } })).status).toBe(401);
    expect((await login("nouveau-secret-123")).status).toBe(401);
    expect((await login("secret-retrouve-42")).status).toBe(200);
    // Le lien est consommé.
    const again = await send("POST", "/auth/reset", { token, password: "encore-un-autre-42" });
    expect(again.status).toBe(400);
    expect((await body(again)).error.code).toBe("invalid-reset");
    expect((await camille()).resetExpiresAt).toBeNull();
  });

  it("un lien se révoque", async () => {
    const { id } = await camille();
    const { token } = await body(send("POST", `/admin/users/${id}/reset`, undefined, admin));
    expect((await send("DELETE", `/admin/users/${id}/reset`, undefined, admin)).status).toBe(200);
    expect((await app.request(`/auth/resets/${token}`)).status).toBe(404);
  });

  it("bannir un compte ferme ses sessions et bloque la connexion", async () => {
    const { id } = await camille();
    const session = cookieOf(await login("secret-retrouve-42"));
    const { token } = await body(send("POST", `/admin/users/${id}/reset`, undefined, admin));

    expect((await send("PATCH", `/admin/users/${id}`, { disabled: true }, admin)).status).toBe(200);
    expect((await camille()).disabledAt).not.toBeNull();
    expect((await app.request("/characters", { headers: { cookie: session } })).status).toBe(401);
    // Le bon mot de passe ne suffit plus, et le message le dit.
    const refused = await login("secret-retrouve-42");
    expect(refused.status).toBe(403);
    expect((await body(refused)).error.code).toBe("account-disabled");
    // Le lien en cours est révoqué, et on ne peut pas en créer un autre.
    expect((await app.request(`/auth/resets/${token}`)).status).toBe(404);
    expect((await send("POST", `/admin/users/${id}/reset`, undefined, admin)).status).toBe(409);

    // Le bannissement levé, le compte retrouve l'accès, personnages compris.
    expect((await send("PATCH", `/admin/users/${id}`, { disabled: false }, admin)).status).toBe(
      200,
    );
    const back = await login("secret-retrouve-42");
    expect(back.status).toBe(200);
    const { characters } = await body(
      app.request("/characters", { headers: { cookie: cookieOf(back) } }),
    );
    expect(characters).toHaveLength(1);
  });

  it("un admin ne peut pas se bannir lui-même", async () => {
    const { user } = await body(app.request("/auth/status", { headers: { cookie: admin } }));
    const response = await send("PATCH", `/admin/users/${user.id}`, { disabled: true }, admin);
    expect(response.status).toBe(400);
  });

  it("répond introuvable pour un compte inconnu", async () => {
    const unknown = "00000000-0000-4000-8000-000000000000";
    expect((await send("POST", `/admin/users/${unknown}/reset`, undefined, admin)).status).toBe(
      404,
    );
    expect((await send("PATCH", `/admin/users/${unknown}`, { disabled: true }, admin)).status).toBe(
      404,
    );
  });
});
