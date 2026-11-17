/**
 * Pages publiques : premier lancement, connexion, inscription sur invitation.
 */
import {
  redirect,
  useLoaderData,
  useNavigate,
  useSearchParams,
  type LoaderFunctionArgs,
} from "react-router";
import { api } from "../api.ts";
import { AccountForm, Field } from "./forms.tsx";

/** Indication commune aux champs de mot de passe. */
const PASSWORD_HINT = "Au moins 10 caractères.";

/** Le premier lancement n'a de sens que tant qu'aucun compte n'est configuré. */
export async function setupLoader() {
  const { setupRequired } = await api.status();
  if (!setupRequired) throw redirect("/login");
  return null;
}

export function SetupPage() {
  const navigate = useNavigate();
  return (
    <AccountForm
      title="Bienvenue"
      intro="Créez le compte administrateur. Les personnages déjà créés lui appartiendront, et c'est lui qui invitera les autres joueurs."
      submitLabel="Créer le compte"
      onSubmit={async ({ name = "", email = "", password = "" }) => {
        await api.setup({ name, email, password });
        await navigate("/");
      }}
    >
      <Field label="Nom affiché" name="name" autoComplete="nickname" />
      <Field label="E-mail" name="email" type="email" autoComplete="email" />
      <Field
        label="Mot de passe"
        name="password"
        type="password"
        autoComplete="new-password"
        hint={PASSWORD_HINT}
      />
    </AccountForm>
  );
}

/** Déjà connecté : la page de connexion renvoie à l'accueil. */
export async function loginLoader() {
  const { user, setupRequired } = await api.status();
  if (setupRequired) throw redirect("/setup");
  if (user) throw redirect("/");
  return null;
}

export function LoginPage() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  // On ne revient qu'à une page de l'application, jamais à une adresse externe.
  const next = params.get("next");
  const target = next?.startsWith("/") && !next.startsWith("//") ? next : "/";
  return (
    <AccountForm
      title="Connexion"
      submitLabel="Se connecter"
      onSubmit={async ({ email = "", password = "" }) => {
        await api.login({ email, password });
        await navigate(target);
      }}
    >
      <Field label="E-mail" name="email" type="email" autoComplete="email" />
      <Field label="Mot de passe" name="password" type="password" autoComplete="current-password" />
    </AccountForm>
  );
}

/** Vérifie le lien d'invitation avant d'afficher le formulaire. */
export async function inviteLoader({ params }: LoaderFunctionArgs) {
  const token = params.token ?? "";
  try {
    await api.checkInvite(token);
    return { token, valid: true };
  } catch {
    return { token, valid: false };
  }
}

export function InvitePage() {
  const { token, valid } = useLoaderData<typeof inviteLoader>();
  const navigate = useNavigate();
  if (!valid) {
    return (
      <main className="mx-auto max-w-sm p-6 pt-16 text-center">
        <h1 className="text-xl font-bold">Invitation expirée</h1>
        <p className="mt-2 text-sm text-neutral-600">
          Ce lien a déjà servi ou n'est plus valable. Demandez-en un nouveau à la personne qui vous
          l'a envoyé.
        </p>
      </main>
    );
  }
  return (
    <AccountForm
      title="Rejoindre Polymorphe"
      intro="Vous avez été invité. Créez votre compte pour gérer vos personnages."
      submitLabel="Créer mon compte"
      onSubmit={async ({ name = "", email = "", password = "" }) => {
        await api.register({ token, name, email, password });
        await navigate("/");
      }}
    >
      <Field label="Nom affiché" name="name" autoComplete="nickname" />
      <Field label="E-mail" name="email" type="email" autoComplete="email" />
      <Field
        label="Mot de passe"
        name="password"
        type="password"
        autoComplete="new-password"
        hint={PASSWORD_HINT}
      />
    </AccountForm>
  );
}
