import {
  createBrowserRouter,
  isRouteErrorResponse,
  Link,
  redirect,
  useRouteError,
  type LoaderFunctionArgs,
} from "react-router";
import { ApiError } from "./api.ts";
import { homeLoader, HomePage } from "./pages/HomePage.tsx";
import { AccountPage } from "./pages/AccountPage.tsx";
import { adminDataLoader, AdminPage } from "./pages/AdminPage.tsx";
import {
  RegisterPage,
  resetLoader,
  ResetPage,
  loginLoader,
  LoginPage,
  setupLoader,
  SetupPage,
} from "./pages/AuthPages.tsx";
import { adminLoader, protectedLoader, ProtectedLayout } from "./session.tsx";
import { characterLoader, CharacterPage } from "./pages/CharacterPage.tsx";
import { PrintPage, printLoader } from "./print/PrintPage.tsx";
import {
  campaignLoader,
  CampaignPage,
  campaignsLoader,
  CampaignsPage,
  joinLoader,
  JoinPage,
} from "./campaigns/CampaignPages.tsx";
import { campaignSheetLoader, CampaignSheetPage } from "./campaigns/CampaignSheetPage.tsx";
import { npcEditLoader, NpcEditPage } from "./campaigns/NpcEditPage.tsx";
import { creationLoader, CreationPage } from "./pages/CreationPage.tsx";
import { editEntryLoader, newEntryLoader, WorkshopEditor } from "./workshop/WorkshopEditor.tsx";
import { entryLoader, WorkshopEntryPage } from "./workshop/WorkshopEntryPage.tsx";
import { WideScreenOnly } from "./layout/WideScreenOnly.tsx";
import { ImportPage } from "./workshop/ImportPage.tsx";
import { workshopIndexLoader, workshopLoader, WorkshopPage } from "./workshop/WorkshopPage.tsx";
import { t } from "./translate.ts";

/**
 * Adresses du workshop d'avant le multi-système (`/workshop/entry/…`) : elles
 * désignaient le contenu D&D 5e. On les garde pour les liens déjà partagés.
 */
function legacyWorkshopLoader({ request }: LoaderFunctionArgs) {
  const url = new URL(request.url);
  return redirect(url.pathname.replace(/^\/workshop\//, "/workshop/dnd5e/") + url.search);
}

/** Affiché quand une page ne peut pas se charger : API arrêtée, personnage inconnu… */
function ErrorPage() {
  const error = useRouteError();
  let message = t("L'application n'a pas pu charger cette page.");
  if (error instanceof ApiError) message = error.message;
  else if (isRouteErrorResponse(error) && typeof error.data === "string" && error.status !== 404)
    message = error.data;
  else if ((isRouteErrorResponse(error) || error instanceof Response) && error.status === 404)
    message = t("Cette page n'existe pas.");
  // Serveur injoignable : arrêté, ou appareil hors ligne (l'application
  // installée s'ouvre alors depuis le cache, mais les fiches demandent le serveur).
  else if (error instanceof TypeError)
    message = t("Le serveur ne répond pas. Vérifiez votre connexion, puis réessayez.");

  return (
    <main className="mx-auto max-w-md p-10 text-center">
      <h1 className="text-xl font-bold">{t("Chargement impossible")}</h1>
      <p className="mt-2 text-ink-soft">{message}</p>
      <Link to="/" className="mt-4 inline-block text-sm underline">
        {t("Retour aux personnages")}
      </Link>
    </main>
  );
}

/** Table des routes de l'application (React Router en mode data). */
export const router = createBrowserRouter([
  // Pages publiques.
  { path: "/setup", element: <SetupPage />, loader: setupLoader, errorElement: <ErrorPage /> },
  { path: "/login", element: <LoginPage />, loader: loginLoader, errorElement: <ErrorPage /> },
  // Même garde que la connexion : déjà connecté, on va à l'accueil.
  {
    path: "/register",
    element: <RegisterPage />,
    loader: loginLoader,
    errorElement: <ErrorPage />,
  },
  {
    path: "/reset/:token",
    element: <ResetPage />,
    loader: resetLoader,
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
        path: "/characters/new/:systemId",
        element: <CreationPage />,
        loader: creationLoader,
        errorElement: <ErrorPage />,
      },
      {
        path: "/characters/:id",
        element: <CharacterPage />,
        loader: characterLoader,
        errorElement: <ErrorPage />,
      },
      // La fiche à imprimer, utilisable aussi sur téléphone (PDF à partager).
      {
        path: "/characters/:id/print",
        element: <PrintPage />,
        loader: printLoader,
        errorElement: <ErrorPage />,
      },
      // Campagnes : la table d'un MJ, rejointe par un lien.
      {
        path: "/campaigns",
        element: <CampaignsPage />,
        loader: campaignsLoader,
        errorElement: <ErrorPage />,
      },
      {
        path: "/campaigns/:id",
        element: <CampaignPage />,
        loader: campaignLoader,
        errorElement: <ErrorPage />,
      },
      {
        path: "/campaigns/:id/characters/:characterId",
        element: <CampaignSheetPage />,
        loader: campaignSheetLoader,
        errorElement: <ErrorPage />,
      },
      // PNJ de la campagne : saisis pour elle, ou leur bloc modifié.
      {
        path: "/campaigns/:id/npcs/new",
        element: <NpcEditPage />,
        loader: npcEditLoader,
        errorElement: <ErrorPage />,
      },
      {
        path: "/campaigns/:id/npcs/:npcId/edit",
        element: <NpcEditPage />,
        loader: npcEditLoader,
        errorElement: <ErrorPage />,
      },
      // Sans session, on passe par la connexion (ou l'inscription), puis on revient ici.
      {
        path: "/join/:code",
        element: <JoinPage />,
        loader: joinLoader,
        errorElement: <ErrorPage />,
      },
      { path: "/account", element: <AccountPage /> },
      // Le workshop demande un grand écran : sur téléphone, un message le remplace.
      {
        element: <WideScreenOnly />,
        children: [
          { path: "/workshop", loader: workshopIndexLoader },
          { path: "/workshop/new/:type", loader: legacyWorkshopLoader },
          { path: "/workshop/entry/:id", loader: legacyWorkshopLoader },
          { path: "/workshop/entry/:id/edit", loader: legacyWorkshopLoader },
          {
            path: "/workshop/:systemId",
            element: <WorkshopPage />,
            loader: workshopLoader,
            errorElement: <ErrorPage />,
          },
          {
            path: "/workshop/:systemId/import",
            element: <ImportPage />,
            loader: workshopLoader,
            errorElement: <ErrorPage />,
          },
          {
            path: "/workshop/:systemId/new/:type",
            element: <WorkshopEditor />,
            loader: newEntryLoader,
            errorElement: <ErrorPage />,
          },
          {
            path: "/workshop/:systemId/entry/:id",
            element: <WorkshopEntryPage />,
            loader: entryLoader,
            errorElement: <ErrorPage />,
          },
          {
            path: "/workshop/:systemId/entry/:id/edit",
            element: <WorkshopEditor />,
            loader: editEntryLoader,
            errorElement: <ErrorPage />,
          },
        ],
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
