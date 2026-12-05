import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

// Ports réglables : les tests de bout en bout lancent leur propre instance à
// côté de celle du développement (WEB_PORT pour le front, API_URL pour l'API).
const webPort = Number(process.env.WEB_PORT ?? 5173);
const apiUrl = process.env.API_URL ?? "http://localhost:3000";

/**
 * Donne au service worker compilé (`dist/sw.js`) une version propre à la
 * compilation : l'empreinte des fichiers produits. Un déploiement qui change
 * le front change donc `sw.js`, ce qui installe le nouveau service worker et
 * vide les caches de l'ancien.
 */
function serviceWorkerVersion(): Plugin {
  return {
    name: "polymorphe-sw-version",
    apply: "build",
    async writeBundle(options, bundle) {
      const version = createHash("sha256")
        .update(Object.keys(bundle).sort().join("\n"))
        .digest("hex")
        .slice(0, 12);
      const file = path.join(options.dir ?? "dist", "sw.js");
      const source = await readFile(file, "utf8");
      await writeFile(
        file,
        source.replace('const VERSION = "dev";', `const VERSION = "${version}";`),
      );
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), serviceWorkerVersion()],
  server: {
    port: webPort,
    strictPort: true,
    // En développement, les appels /api sont relayés vers l'API locale,
    // ce qui évite toute configuration CORS.
    proxy: {
      "/api": {
        target: apiUrl,
        rewrite: (path) => path.replace(/^\/api/, ""),
      },
    },
  },
});
