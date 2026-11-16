import { serve } from "@hono/node-server";
import { app } from "./app.ts";

// Port d'écoute, configurable par variable d'environnement (3000 par défaut).
const port = Number(process.env.PORT ?? 3000);

serve({ fetch: app.fetch, port }, (info) => {
  console.log(`API Polymorphe à l'écoute sur http://localhost:${info.port}`);
});
