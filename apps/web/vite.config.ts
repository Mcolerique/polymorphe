import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

// Ports réglables : les tests de bout en bout lancent leur propre instance à
// côté de celle du développement (WEB_PORT pour le front, API_URL pour l'API).
const webPort = Number(process.env.WEB_PORT ?? 5173);
const apiUrl = process.env.API_URL ?? "http://localhost:3000";

export default defineConfig({
  plugins: [react(), tailwindcss()],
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
