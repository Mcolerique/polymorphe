import { createBrowserRouter, isRouteErrorResponse, Link, useRouteError } from "react-router";
import { ApiError } from "./api.ts";
import { homeLoader, HomePage } from "./pages/HomePage.tsx";
import { AccountPage } from "./pages/AccountPage.tsx";
import { adminDataLoader, AdminPage } from "./pages/AdminPage.tsx";
import {
  inviteLoader,
  InvitePage,
  loginLoader,
  LoginPage,
  setupLoader,
  SetupPage,
} from "./pages/AuthPages.tsx";
import { adminLoader, protectedLoader, ProtectedLayout } from "./session.tsx";
import { sheetLoader, SheetPage } from "./sheet/SheetPage.tsx";
import { editEntryLoader, newEntryLoader, WorkshopEditor } from "./workshop/WorkshopEditor.tsx";
import { entryLoader, WorkshopEntryPage } from "./workshop/WorkshopEntryPage.tsx";
import { WorkshopPage } from "./workshop/WorkshopPage.tsx";

/** Affiché quand une page ne peut pas se charger : API arrêtée, personnage inconnu… */
function ErrorPage() {
  const error = useRouteError();
  let message = "L'application n'a pas pu charger cette page.";
  if (error instanceof ApiError) message = error.message;
  else if (isRouteErrorResponse(error) && error.status === 404)
    message = "Cette page n'existe pas.";
  else if (error instanceof TypeError)
    message = "L'API ne répond pas. Vérifiez qu'elle est lancée.";

  return (
    <main className="mx-auto max-w-md p-10 text-center">
      <h1 className="text-xl font-bold">Chargement impossible</h1>
      <p className="mt-2 text-neutral-600">{message}</p>
      <Link to="/" className="mt-4 inline-block text-sm underline">
        Retour aux personnages
      </Link>
    </main>
  );
}

/** Table des routes de l'application (React Router en mode data). */
export const router = createBrowserRouter([
  // Pages publiques.
  { path: "/setup", element: <SetupPage />, loader: setupLoader, errorElement: <ErrorPage /> },
  { path: "/login", element: <LoginPage />, loader: loginLoader, errorElement: <ErrorPage /> },
  {
    path: "/invite/:token",
    element: <InvitePage />,
    loader: inviteLoader,
    errorElement: <ErrorPage />,
  },
  // Pages réservées aux comptes connectés.
  {
    id: "protected",
    element: <ProtectedLayout />,
    loader: protectedLoader,
    errorElement: <ErrorPage />,
    children: [
      { path: "/", element: <HomePage />, loader: homeLoader, errorElement: <ErrorPage /> },
      {
        path: "/characters/:id",
        element: <SheetPage />,
        loader: sheetLoader,
        errorElement: <ErrorPage />,
      },
      { path: "/account", element: <AccountPage /> },
      { path: "/workshop", element: <WorkshopPage />, errorElement: <ErrorPage /> },
      {
        path: "/workshop/new/:type",
        element: <WorkshopEditor />,
        loader: newEntryLoader,
        errorElement: <ErrorPage />,
      },
      {
        path: "/workshop/entry/:id",
        element: <WorkshopEntryPage />,
        loader: entryLoader,
        errorElement: <ErrorPage />,
      },
      {
        path: "/workshop/entry/:id/edit",
        element: <WorkshopEditor />,
        loader: editEntryLoader,
        errorElement: <ErrorPage />,
      },
      {
        path: "/admin",
        element: <AdminPage />,
        loader: async (args) => {
          await adminLoader(args);
          return adminDataLoader();
        },
        errorElement: <ErrorPage />,
      },
    ],
  },
]);
