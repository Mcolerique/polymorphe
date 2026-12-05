import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { RouterProvider } from "react-router";
import { router } from "./router.tsx";
import "./index.css";
// Pose le mode clair ou sombre avant le premier affichage.
import "./theme/theme.ts";
// Application installable : service worker et proposition d'installation.
import "./pwa.ts";

// Point d'entrée du front : monte l'application React dans la page.
const root = document.getElementById("root");
if (!root) {
  throw new Error("Élément #root introuvable dans index.html");
}

createRoot(root).render(
  <StrictMode>
    <RouterProvider router={router} />
  </StrictMode>,
);
