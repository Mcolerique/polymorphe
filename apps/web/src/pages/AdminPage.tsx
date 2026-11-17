import { useState } from "react";
import { useLoaderData, useRevalidator } from "react-router";
import { api, ApiError } from "../api.ts";
import { Button, Card, SectionTitle } from "../ui.tsx";

/** Charge les invitations et les comptes. */
export async function adminDataLoader() {
  const [invites, users] = await Promise.all([api.invites(), api.users()]);
  return { invites, users };
}

const date = (value: string) => new Date(value).toLocaleDateString("fr-FR");

/** État lisible d'une invitation. */
function inviteState(invite: { usedAt: string | null; usedBy: string | null; expiresAt: string }) {
  if (invite.usedAt)
    return `Utilisée par ${invite.usedBy ?? "un compte supprimé"} le ${date(invite.usedAt)}`;
  if (new Date(invite.expiresAt) < new Date()) return "Expirée";
  return `Valable jusqu'au ${date(invite.expiresAt)}`;
}

/** Page d'administration : invitations et comptes. */
export function AdminPage() {
  const { invites, users } = useLoaderData<typeof adminDataLoader>();
  const revalidator = useRevalidator();
  const [note, setNote] = useState("");
  // Le lien n'est connu qu'à la création : on l'affiche tant que la page reste ouverte.
  const [link, setLink] = useState("");
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState("");

  const create = async () => {
    setError("");
    try {
      const { token } = await api.createInvite(note.trim());
      setLink(`${window.location.origin}/invite/${token}`);
      setCopied(false);
      setNote("");
      await revalidator.revalidate();
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : "Le serveur ne répond pas.");
    }
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
    } catch {
      // Copie refusée par le navigateur : le lien reste sélectionnable à la main.
    }
  };

  const revoke = async (id: string) => {
    await api.revokeInvite(id);
    await revalidator.revalidate();
  };

  return (
    <main className="mx-auto max-w-3xl p-6">
      <h1 className="mb-4 text-2xl font-bold">Administration</h1>

      <Card>
        <SectionTitle>Inviter quelqu'un</SectionTitle>
        <p className="mb-2 text-sm text-neutral-600">
          Le lien permet de créer un seul compte et reste valable 7 jours. Il n'est affiché qu'une
          fois : copiez-le et envoyez-le vous-même.
        </p>
        <div className="flex flex-wrap gap-2">
          <input
            aria-label="Note sur l'invitation"
            placeholder="Note : pour Camille"
            value={note}
            onChange={(event) => setNote(event.target.value)}
            className="min-w-48 flex-1 rounded-md border border-neutral-300 px-2 py-1 text-sm"
          />
          <Button variant="primary" onClick={create}>
            Créer un lien d'invitation
          </Button>
        </div>
        {error && <p className="mt-2 text-sm text-red-700">{error}</p>}
        {link && (
          <div className="mt-3 flex flex-wrap items-center gap-2 rounded-md bg-neutral-100 p-2 text-sm">
            <code className="min-w-0 flex-1 break-all">{link}</code>
            <Button onClick={copy}>{copied ? "Copié" : "Copier"}</Button>
          </div>
        )}

        <SectionTitle>Invitations</SectionTitle>
        {invites.length === 0 ? (
          <p className="text-sm text-neutral-500">Aucune invitation pour l'instant.</p>
        ) : (
          <ul className="text-sm">
            {invites.map((invite) => (
              <li
                key={invite.id}
                className="flex items-center gap-2 border-b border-neutral-100 py-1"
              >
                <span className="flex-1">
                  {invite.note || "Sans note"}{" "}
                  <span className="text-xs text-neutral-500">· {inviteState(invite)}</span>
                </span>
                {!invite.usedAt && (
                  <Button variant="ghost" onClick={() => revoke(invite.id)}>
                    Révoquer
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card className="mt-4">
        <SectionTitle>Comptes</SectionTitle>
        <ul className="text-sm">
          {users.map((user) => (
            <li key={user.id} className="flex items-center gap-2 border-b border-neutral-100 py-1">
              <span className="flex-1">
                {user.name} <span className="text-xs text-neutral-500">{user.email}</span>
              </span>
              <span className="text-xs text-neutral-500">
                {user.role === "admin" ? "Admin" : "Joueur"} · depuis le {date(user.createdAt)}
              </span>
            </li>
          ))}
        </ul>
      </Card>
    </main>
  );
}
