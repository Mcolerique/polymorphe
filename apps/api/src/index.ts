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
const database = await openDatabase({
  url: process.env.DATABASE_URL,
  dataDir: process.env.PGLITE_DIR ?? ".data/pglite",
});

// Arrêt propre. La base embarquée doit être fermée avant la fin du processus :
// tuée en pleine écriture, elle peut ne plus se rouvrir. `node --watch` envoie
// SIGTERM à chaque redémarrage, Ctrl+C envoie SIGINT.
// Le serveur n'existe qu'une fois le contenu synchronisé, d'où la boîte modifiable.
const running: { server?: ReturnType<typeof serve> } = {};
let stopping = false;
const shutdown = async () => {
  if (stopping) return;
  stopping = true;
  running.server?.close();
  await database.close();
  process.exit(0);
};
process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);

// Le contenu officiel de chaque système est aligné sur celui livré avec le code.
for (const system of systems.values()) {
  const written = await syncSystemContent(database.db, system.id, system.loadContent());
  if (written) console.log(`Contenu officiel mis à jour : ${system.id}`);
}

running.server = serve({ fetch: createApp(database.db).fetch, port }, (info) => {
  console.log(`API Polymorphe à l'écoute sur http://localhost:${info.port}`);
});
