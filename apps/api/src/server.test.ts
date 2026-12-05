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
  writeFileSync(path.join(dir, "sw.js"), "self.addEventListener('fetch', () => {});");
  writeFileSync(path.join(dir, "manifest.webmanifest"), '{"name":"Polymorphe"}');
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

  it("sert le service worker et le manifeste sans cache durable", async () => {
    const worker = await server.request("/sw.js");
    expect(worker.status).toBe(200);
    expect(worker.headers.get("cache-control")).toBe("no-cache");
    const manifest = await server.request("/manifest.webmanifest");
    expect(manifest.headers.get("content-type")).toBe("application/manifest+json");
    expect(manifest.headers.get("cache-control")).toBe("no-cache");
    expect(await manifest.json()).toEqual({ name: "Polymorphe" });
  });

  it("ne fait pas passer la page d'entrée pour un manifeste absent", async () => {
    // Un front compilé sans manifeste : l'adresse retombe sur la page d'entrée,
    // qui doit garder son propre type.
    const dir = mkdtempSync(path.join(tmpdir(), "polymorphe-front-"));
    writeFileSync(path.join(dir, "index.html"), "<!doctype html><title>Polymorphe</title>");
    const response = await createServer(database.db, dir).request("/manifest.webmanifest");
    expect(response.headers.get("content-type")).toContain("text/html");
  });

  it("renvoie la page d'entrée pour les adresses du front", async () => {
    for (const address of ["/", "/characters/123", "/workshop/entry/item%3Ax"]) {
      const response = await server.request(address);
      expect(response.status).toBe(200);
      expect(await response.text()).toContain("<title>Polymorphe</title>");
    }
  });
});
