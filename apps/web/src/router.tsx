import { createBrowserRouter } from "react-router";
import { HomePage } from "./pages/HomePage.tsx";

/**
 * Table des routes de l'application (React Router en mode data).
 * Les pages de fiche et du workshop s'ajouteront ici.
 */
export const router = createBrowserRouter([{ path: "/", element: <HomePage /> }]);
