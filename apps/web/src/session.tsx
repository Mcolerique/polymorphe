/**
 * Session côté navigateur : qui est connecté, et la mise en page commune des
 * pages réservées aux comptes connectés.
 */
import { createContext, useContext } from "react";
import {
  Link,
  Outlet,
  redirect,
  useLoaderData,
  useNavigate,
  type LoaderFunctionArgs,
} from "react-router";
import { api, type SessionUser } from "./api.ts";
import { Button } from "./ui.tsx";

const SessionContext = createContext<SessionUser | null>(null);

/** L'utilisateur connecté. Utilisable dans toutes les pages protégées. */
export function useSessionUser(): SessionUser {
  const user = useContext(SessionContext);
  if (!user) throw new Error("useSessionUser doit être utilisé dans une page protégée");
  return user;
}

/**
 * Chargement des pages protégées : envoie vers le premier lancement ou la
 * connexion si besoin, en retenant la page demandée.
 */
export async function protectedLoader({ request }: LoaderFunctionArgs): Promise<SessionUser> {
  const { user, setupRequired } = await api.status();
  if (setupRequired) throw redirect("/setup");
  if (!user) {
    const url = new URL(request.url);
    throw redirect(`/login?next=${encodeURIComponent(url.pathname + url.search)}`);
  }
  return user;
}

/** Chargement des pages réservées aux admins. */
export async function adminLoader(args: LoaderFunctionArgs): Promise<SessionUser> {
  const user = await protectedLoader(args);
  if (user.role !== "admin") throw redirect("/");
  return user;
}

/** Mise en page des pages protégées : une barre en haut, puis la page. */
export function ProtectedLayout() {
  const user = useLoaderData<typeof protectedLoader>();
  const navigate = useNavigate();

  const logout = async () => {
    await api.logout();
    await navigate("/login");
  };

  return (
    <SessionContext.Provider value={user}>
      <nav className="flex items-center gap-4 border-b border-neutral-200 bg-white px-4 py-2 text-sm">
        <Link to="/" className="font-bold">
          Polymorphe
        </Link>
        <Link to="/" className="text-neutral-600 hover:text-neutral-900">
          Personnages
        </Link>
        <Link to="/workshop" className="text-neutral-600 hover:text-neutral-900">
          Workshop
        </Link>
        {user.role === "admin" && (
          <Link to="/admin" className="text-neutral-600 hover:text-neutral-900">
            Administration
          </Link>
        )}
        <span className="ml-auto text-neutral-500">{user.name}</span>
        <Link to="/account" className="text-neutral-600 hover:text-neutral-900">
          Mon compte
        </Link>
        <Button variant="ghost" onClick={logout}>
          Se déconnecter
        </Button>
      </nav>
      <Outlet />
    </SessionContext.Provider>
  );
}
