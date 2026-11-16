import { serve } from "@hono/node-server";
import { createApp } from "./app.ts";
import { syncSystemContent } from "./content.ts";
import { openDatabase } from "./database.ts";
import { systems } from "./systems.ts";

// Configuration par variables d'environnement.
// - PORT : port d'écoute (3000 par défaut)
// - DATABASE_URL : serveur PostgreSQL (production)
// - PGLITE_DIR : dossier de la base embarquée quand DATABASE_URL est absent
const port = Number(process.env.PORT ?? 3000);
const { db } = await openDatabase({
  url: process.env.DATABASE_URL,
  dataDir: process.env.PGLITE_DIR ?? ".data/pglite",
});

// Le contenu officiel de chaque système est aligné sur celui livré avec le code.
for (const system of systems.values()) {
  await syncSystemContent(db, system.id, system.loadContent());
}

serve({ fetch: createApp(db).fetch, port }, (info) => {
  console.log(`API Polymorphe à l'écoute sur http://localhost:${info.port}`);
});
