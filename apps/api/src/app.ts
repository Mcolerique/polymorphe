import { Hono } from "hono";

/**
 * Application HTTP de l'API. Elle est séparée du démarrage du serveur
 * (index.ts) pour pouvoir être testée sans ouvrir de port.
 */
export const app = new Hono();

// Sonde de vie : utilisée par Docker et par le proxy pour savoir si l'API répond.
app.get("/health", (c) => c.json({ status: "ok" }));
