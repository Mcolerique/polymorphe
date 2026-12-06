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
import { LanguageSwitch } from "./LanguageSwitch.tsx";
import { ThemeSwitch } from "./theme/ThemeSwitch.tsx";
import { useScreenMode } from "./layout/consultation.tsx";
import { t } from "./translate.ts";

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

/** Ferme la session et renvoie vers la page de connexion. */
export function LogoutButton({ className }: { className?: string }) {
  const navigate = useNavigate();
  const logout = async () => {
    await api.logout();
    await navigate("/login");
  };
  return (
    <Button variant="ghost" className={className} onClick={logout}>
      {t("Se déconnecter")}
    </Button>
  );
}

/** Mise en page des pages protégées : une barre en haut, puis la page. */
export function ProtectedLayout() {
  const user = useLoaderData<typeof protectedLoader>();
  // Sur téléphone, pas de workshop : son lien disparaît de la barre.
  const { narrow, consultation } = useScreenMode();

  return (
    <SessionContext.Provider value={user}>
      {/* Sur un écran étroit, la barre passe sur plusieurs lignes. */}
      {/* La navigation ne s'imprime pas : la fiche à imprimer prend toute la page. */}
      <nav className="flex flex-wrap print:hidden items-center gap-x-4 gap-y-1 border-b border-line bg-surface px-4 py-2 text-sm">
        <Link to="/" className="font-bold">
          {t("Polymorphe")}
        </Link>
        {/* Sur téléphone, le nom du site mène déjà à la liste des personnages. */}
        {!narrow && (
          <Link to="/" className="text-ink-soft hover:text-ink">
            {t("Personnages")}
          </Link>
        )}
        <Link to="/campaigns" className="text-ink-soft hover:text-ink">
          {t("Campagnes")}
        </Link>
        {!consultation && (
          <Link to="/workshop" className="text-ink-soft hover:text-ink">
            {t("Workshop")}
          </Link>
        )}
        {/* Sur téléphone, l'administration se rejoint depuis « Mon compte ». */}
        {!narrow && user.role === "admin" && (
          <Link to="/admin" className="text-ink-soft hover:text-ink">
            {t("Administration")}
          </Link>
        )}
        <span className="ml-auto text-muted">{narrow ? null : user.name}</span>
        <Link to="/account" className="text-ink-soft hover:text-ink">
          {t("Mon compte")}
        </Link>
        {/* Sur téléphone, la barre ne garde que l'essentiel : la déconnexion
            passe sur l'accueil et « Mon compte », le thème et la langue sur
            « Mon compte ». */}
        {!narrow && (
          <>
            <LogoutButton />
            <ThemeSwitch />
            <LanguageSwitch />
          </>
        )}
      </nav>
      <Outlet />
    </SessionContext.Provider>
  );
}
