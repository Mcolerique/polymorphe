import { useState } from "react";
import { useLoaderData, useRevalidator } from "react-router";
import { api, ApiError, type UserSummary } from "../api.ts";
import { useSessionUser } from "../session.tsx";
import { Button, Card, SectionTitle } from "../ui.tsx";
import { LOCALE, t } from "../translate.ts";

/** Charge les invitations et les comptes. */
export async function adminDataLoader() {
  const [invites, users] = await Promise.all([api.invites(), api.users()]);
  return { invites, users };
}

const date = (value: string) => new Date(value).toLocaleDateString(LOCALE);

/** État lisible d'une invitation. */
function inviteState(invite: { usedAt: string | null; usedBy: string | null; expiresAt: string }) {
  if (invite.usedAt)
    return t("Utilisée par {0} le {1}", [
      invite.usedBy ?? t("un compte supprimé"),
      date(invite.usedAt),
    ]);
  if (new Date(invite.expiresAt) < new Date()) return t("Expirée");
  return t("Valable jusqu'au {0}", [date(invite.expiresAt)]);
}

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
 * réinitialiser le mot de passe ou désactiver l'accès.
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
    const disabling = !user.disabledAt;
    if (
      disabling &&
      !window.confirm(
        t(
          "Désactiver le compte de {0} ? Ses sessions seront fermées et il ne pourra plus se connecter. Ses personnages sont conservés.",
          [user.name],
        ),
      )
    ) {
      return;
    }
    void run(async () => {
      await api.setDisabled(user.id, disabling);
      setLink("");
    });
  };

  return (
    <li className="border-b border-line py-2">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <span className="min-w-40 flex-1">
          {user.name} <span className="text-xs text-muted">{user.email}</span>
          {user.disabledAt && (
            <span className="ml-2 rounded-field bg-danger-soft px-1.5 py-0.5 text-xs text-danger">
              {t("Désactivé")}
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
            {user.disabledAt ? t("Réactiver") : t("Désactiver")}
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

/** Page d'administration : invitations et comptes. */
export function AdminPage() {
  const { invites, users } = useLoaderData<typeof adminDataLoader>();
  const me = useSessionUser();
  const revalidator = useRevalidator();
  const [note, setNote] = useState("");
  // Le lien n'est connu qu'à la création : on l'affiche tant que la page reste ouverte.
  const [link, setLink] = useState("");
  const [error, setError] = useState("");

  const create = async () => {
    setError("");
    try {
      const { token } = await api.createInvite(note.trim());
      setLink(`${window.location.origin}/invite/${token}`);
      setNote("");
      await revalidator.revalidate();
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : t("Le serveur ne répond pas."));
    }
  };

  const revoke = async (id: string) => {
    await api.revokeInvite(id);
    await revalidator.revalidate();
  };

  return (
    <main className="mx-auto max-w-3xl p-4 md:p-6">
      <h1 className="mb-4 text-2xl font-bold">{t("Administration")}</h1>

      <Card>
        <SectionTitle>{t("Inviter quelqu'un")}</SectionTitle>
        <p className="mb-2 text-sm text-ink-soft">
          {t(
            "Le lien permet de créer un seul compte et reste valable 7 jours. Il n'est affiché qu'une fois : copiez-le et envoyez-le vous-même.",
          )}
        </p>
        <div className="flex flex-wrap gap-2">
          <input
            aria-label={t("Note sur l'invitation")}
            placeholder={t("Note : pour Camille")}
            value={note}
            onChange={(event) => setNote(event.target.value)}
            className="min-w-48 flex-1 rounded-field border border-line-strong px-2 py-1 text-sm"
          />
          <Button variant="primary" onClick={create}>
            {t("Créer un lien d'invitation")}
          </Button>
        </div>
        {error && <p className="mt-2 text-sm text-danger">{error}</p>}
        {link && <LinkBox link={link} />}

        <SectionTitle>{t("Invitations")}</SectionTitle>
        {invites.length === 0 ? (
          <p className="text-sm text-muted">{t("Aucune invitation pour l'instant.")}</p>
        ) : (
          <ul className="text-sm">
            {invites.map((invite) => (
              <li key={invite.id} className="flex items-center gap-2 border-b border-line py-1">
                <span className="flex-1">
                  {invite.note || t("Sans note")}{" "}
                  <span className="text-xs text-muted">· {inviteState(invite)}</span>
                </span>
                {!invite.usedAt && (
                  <Button variant="ghost" onClick={() => revoke(invite.id)}>
                    {t("Révoquer")}
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card className="mt-4">
        <SectionTitle>{t("Comptes")}</SectionTitle>
        <ul className="text-sm">
          {users.map((user) => (
            <UserRow key={user.id} user={user} self={user.id === me.id} />
          ))}
        </ul>
      </Card>
    </main>
  );
}
