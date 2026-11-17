import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { openDatabase, type DatabaseHandle } from "./database.ts";
import { createServer } from "./server.ts";

let database: DatabaseHandle;
let server: ReturnType<typeof createServer>;

beforeAll(async () => {
  database = await openDatabase();
  // Un faux front compilé : une page d'entrée et un fichier d'assets.
  const dir = mkdtempSync(path.join(tmpdir(), "polymorphe-front-"));
  mkdirSync(path.join(dir, "assets"));
  writeFileSync(path.join(dir, "index.html"), "<!doctype html><title>Polymorphe</title>");
  writeFileSync(path.join(dir, "assets", "app-abc123.js"), "console.log('ok');");
  server = createServer(database.db, dir);
});

afterAll(() => database.close());

describe("serveur de production", () => {
  it("sert l'API sous /api", async () => {
    const response = await server.request("/api/health");
    expect(await response.json()).toEqual({ status: "ok" });
    expect((await server.request("/api/auth/status")).status).toBe(200);
  });

  it("répond en erreur d'API pour une route d'API inconnue", async () => {
    const response = await server.request("/api/nimporte-quoi");
    expect(response.status).toBe(404);
    const body = (await response.json()) as { error: { code: string } };
    expect(body.error.code).toBe("not-found");
  });

  it("sert les fichiers du front, mis en cache longtemps", async () => {
    const response = await server.request("/assets/app-abc123.js");
    expect(response.status).toBe(200);
    expect(await response.text()).toContain("console.log");
    expect(response.headers.get("cache-control")).toContain("immutable");
  });

  it("renvoie la page d'entrée pour les adresses du front", async () => {
    for (const address of ["/", "/characters/123", "/workshop/entry/item%3Ax"]) {
      const response = await server.request(address);
      expect(response.status).toBe(200);
      expect(await response.text()).toContain("<title>Polymorphe</title>");
    }
  });
});
