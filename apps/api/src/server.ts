/**
 * Application complète, telle qu'elle est servie en production.
 *
 * En développement, Vite sert le front et relaie `/api` vers l'API. En
 * production, un seul processus fait les deux : l'API répond sous `/api`, et
 * tout le reste vient des fichiers compilés du front. Les adresses inconnues
 * reçoivent `index.html`, pour que le routeur du front les prenne en charge
 * (une page rechargée sur `/characters/…` doit fonctionner).
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { serveStatic } from "@hono/node-server/serve-static";
import { Hono } from "hono";
import { createApp } from "./app.ts";
import type { Database } from "./database.ts";

/**
 * @param staticDir dossier du front compilé ; absent, seule l'API est servie
 *                  (sans préfixe, comme en développement derrière Vite)
 */
export function createServer(db: Database, staticDir?: string) {
  const api = createApp(db);
  if (!staticDir) return api;

  const root = path.resolve(staticDir);
  // Lu une fois au démarrage : la page d'entrée ne change pas sans nouvelle image.
  const indexHtml = readFileSync(path.join(root, "index.html"), "utf8");

  return (
    new Hono()
      .route("/api", api)
      // Une route d'API inconnue reste une erreur d'API, pas la page d'accueil.
      .all("/api/*", (c) =>
        c.json({ error: { code: "not-found", message: "Route inconnue." } }, 404),
      )
      // Les fichiers compilés portent une empreinte dans leur nom : on peut les
      // garder en cache indéfiniment.
      .use("/assets/*", async (c, next) => {
        await next();
        if (c.res.status === 200) {
          c.res.headers.set("Cache-Control", "public, max-age=31536000, immutable");
        }
      })
      // Le service worker et le manifeste de l'application installable sont
      // revérifiés à chaque visite : c'est par eux qu'arrive une nouvelle version.
      .use("/sw.js", async (c, next) => {
        await next();
        c.res.headers.set("Cache-Control", "no-cache");
      })
      .use("/manifest.webmanifest", async (c, next) => {
        await next();
        // Sans manifeste dans le front compilé, l'adresse retombe sur la page
        // d'entrée : elle garde alors son type.
        const html = c.res.headers.get("Content-Type")?.startsWith("text/html");
        if (c.res.status === 200 && !html) {
          c.res.headers.set("Content-Type", "application/manifest+json");
          c.res.headers.set("Cache-Control", "no-cache");
        }
      })
      .use("/*", serveStatic({ root }))
      .get("*", (c) => {
        c.header("Cache-Control", "no-cache");
        return c.html(indexHtml);
      })
  );
}
