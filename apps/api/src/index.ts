import { serve } from "@hono/node-server";
import { createServer } from "./server.ts";
import { syncSystemContent } from "./content.ts";
import { openDatabase } from "./database.ts";
import { systems } from "./systems.ts";

// Configuration par variables d'environnement.
// - PORT : port d'écoute (3000 par défaut)
// - DATABASE_URL : serveur PostgreSQL (production)
// - PGLITE_DIR : dossier de la base embarquée quand DATABASE_URL est absent
// - STATIC_DIR : dossier du front compilé ; s'il est donné (production), l'API
//   passe sous `/api` et le front est servi par le même processus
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

const app = createServer(database.db, process.env.STATIC_DIR);
running.server = serve({ fetch: app.fetch, port }, (info) => {
  console.log(`Polymorphe à l'écoute sur http://localhost:${info.port}`);
});
