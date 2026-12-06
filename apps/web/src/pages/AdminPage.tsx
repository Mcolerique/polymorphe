/**
 * Page d'administration : la liste des comptes, avec de quoi réinitialiser un
 * mot de passe ou bannir un compte. L'inscription est ouverte : il n'y a plus
 * d'invitation à gérer.
 */
import { useState } from "react";
import { useLoaderData, useRevalidator } from "react-router";
import { api, ApiError, type UserSummary } from "../api.ts";
import { useSessionUser } from "../session.tsx";
import { Button, Card, SectionTitle } from "../ui.tsx";
import { LOCALE, t } from "../translate.ts";

/** Charge les comptes. */
export async function adminDataLoader() {
  return { users: await api.users() };
}

const date = (value: string) => new Date(value).toLocaleDateString(LOCALE);

/** Lien à transmettre, avec un bouton pour le copier. */
function LinkBox({ link }: { link: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
    } catch {
      // Copie refusée par le navigateur : le lien reste sélectionnable à la main.
    }
  };
  return (
    <div className="mt-2 flex flex-wrap items-center gap-2 rounded-field bg-surface-2 p-2 text-sm">
      <code className="min-w-0 flex-1 break-all">{link}</code>
      <Button onClick={copy}>{copied ? t("Copié") : t("Copier")}</Button>
    </div>
  );
}

/**
 * Un compte : son état, et pour les autres comptes que le sien, de quoi
 * réinitialiser le mot de passe ou bannir le compte.
 */
function UserRow({ user, self }: { user: UserSummary; self: boolean }) {
  const revalidator = useRevalidator();
  // Le lien n'est connu qu'à la création : on l'affiche tant que la page reste ouverte.
  const [link, setLink] = useState("");
  const [error, setError] = useState("");

  /** Lance une action, recharge la liste, et affiche l'erreur éventuelle. */
  const run = async (action: () => Promise<void>) => {
    setError("");
    try {
      await action();
      await revalidator.revalidate();
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : t("Le serveur ne répond pas."));
    }
  };

  const createReset = () =>
    run(async () => {
      const { token } = await api.createReset(user.id);
      setLink(`${window.location.origin}/reset/${token}`);
    });
  const revokeReset = () =>
    run(async () => {
      await api.revokeReset(user.id);
      setLink("");
    });
  const toggle = () => {
    const banning = !user.disabledAt;
    if (
      banning &&
      !window.confirm(
        t(
          "Bannir le compte {0} ? Ses sessions seront fermées et il ne pourra plus se connecter. Ses personnages sont conservés.",
          [user.username],
        ),
      )
    ) {
      return;
    }
    void run(async () => {
      await api.setBanned(user.id, banning);
      setLink("");
    });
  };

  return (
    <li className="border-b border-line py-2">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <span className="min-w-40 flex-1">
          {user.name} {user.email && <span className="text-xs text-muted">{user.email}</span>}
          {user.disabledAt && (
            <span className="ml-2 rounded-field bg-danger-soft px-1.5 py-0.5 text-xs text-danger">
              {t("Banni")}
            </span>
          )}
        </span>
        <span className="text-xs text-muted">
          {user.role === "admin" ? t("Admin") : t("Joueur")} {t("· depuis le")}{" "}
          {date(user.createdAt)}
        </span>
      </div>
      {!self && (
        <div className="mt-1 flex flex-wrap items-center gap-2">
          {!user.disabledAt && (
            <Button onClick={() => void createReset()}>
              {user.resetExpiresAt
                ? t("Nouveau lien de réinitialisation")
                : t("Réinitialiser le mot de passe")}
            </Button>
          )}
          <Button variant="ghost" onClick={toggle}>
            {user.disabledAt ? t("Lever le bannissement") : t("Bannir")}
          </Button>
          {user.resetExpiresAt && (
            <span className="text-xs text-muted">
              {t("Lien de réinitialisation valable jusqu'au {0}", [date(user.resetExpiresAt)])}{" "}
              <button
                type="button"
                className="underline hover:text-ink"
                onClick={() => void revokeReset()}
              >
                {t("Révoquer")}
              </button>
            </span>
          )}
        </div>
      )}
      {error && <p className="mt-1 text-sm text-danger">{error}</p>}
      {link && (
        <>
          <p className="mt-2 text-xs text-ink-soft">
            {t(
              "Le lien permet de choisir un nouveau mot de passe et reste valable 3 jours. Il n'est affiché qu'une fois : copiez-le et envoyez-le vous-même.",
            )}
          </p>
          <LinkBox link={link} />
        </>
      )}
    </li>
  );
}

/** Page d'administration : les comptes. */
export function AdminPage() {
  const { users } = useLoaderData<typeof adminDataLoader>();
  const me = useSessionUser();

  return (
    <main className="mx-auto max-w-3xl p-4 md:p-6">
      <h1 className="mb-4 text-2xl font-bold">{t("Administration")}</h1>

      <Card>
        <SectionTitle>{t("Comptes")}</SectionTitle>
        <p className="mb-2 text-sm text-ink-soft">
          {t(
            "Chacun peut créer son compte depuis la page de connexion. Un compte banni ne peut plus se connecter ; ses personnages sont conservés.",
          )}
        </p>
        <ul className="text-sm">
          {users.map((user) => (
            <UserRow key={user.id} user={user} self={user.id === me.id} />
          ))}
        </ul>
      </Card>
    </main>
  );
}
