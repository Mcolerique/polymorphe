/**
 * Pages publiques : premier lancement, connexion, inscription,
 * réinitialisation du mot de passe.
 */
import {
  Link,
  redirect,
  useLoaderData,
  useNavigate,
  useSearchParams,
  type LoaderFunctionArgs,
} from "react-router";
import { api } from "../api.ts";
import { AccountForm, Field } from "./forms.tsx";
import { LanguageSwitch } from "../LanguageSwitch.tsx";
import { ThemeSwitch } from "../theme/ThemeSwitch.tsx";
import { t } from "../translate.ts";

/** Indication commune aux champs de mot de passe. */
const PASSWORD_HINT = t("Au moins 10 caractères.");

/**
 * Champs d'un nouveau compte : identifiant, e-mail facultatif, mot de passe.
 * Les mêmes pour l'admin du premier lancement et pour l'inscription.
 */
function NewAccountFields() {
  return (
    <>
      <Field
        label={t("Identifiant")}
        name="username"
        autoComplete="username"
        hint={t("3 à 30 caractères : lettres sans accent, chiffres, . _ -")}
      />
      <Field
        label={t("E-mail (facultatif)")}
        name="email"
        type="email"
        autoComplete="email"
        optional
      />
      <Field
        label={t("Mot de passe")}
        name="password"
        type="password"
        autoComplete="new-password"
        hint={PASSWORD_HINT}
      />
    </>
  );
}

/** Lien discret sous un formulaire public, vers la page voisine. */
function AsideLink({ text, to, label }: { text: string; to: string; label: string }) {
  return (
    <p className="mt-4 text-center text-sm text-ink-soft">
      {text}{" "}
      <Link to={to} className="underline hover:text-ink">
        {label}
      </Link>
    </p>
  );
}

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
      title={t("Bienvenue")}
      intro={t(
        "Créez le compte administrateur. Les personnages déjà créés lui appartiendront. Les autres joueurs créeront ensuite leur compte eux-mêmes.",
      )}
      submitLabel={t("Créer le compte")}
      onSubmit={async ({ username = "", email = "", password = "" }) => {
        await api.setup({ username, email, password });
        await navigate("/");
      }}
    >
      <NewAccountFields />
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
      title={t("Connexion")}
      submitLabel={t("Se connecter")}
      onSubmit={async ({ login = "", password = "" }) => {
        await api.login({ login, password });
        await navigate(target);
      }}
      after={
        <AsideLink
          text={t("Pas encore de compte ?")}
          to={`/register${next ? `?next=${encodeURIComponent(target)}` : ""}`}
          label={t("Créer un compte")}
        />
      }
    >
      <Field label={t("Identifiant ou e-mail")} name="login" autoComplete="username" />
      <Field
        label={t("Mot de passe")}
        name="password"
        type="password"
        autoComplete="current-password"
      />
    </AccountForm>
  );
}

/** Inscription ouverte à tous : un identifiant et un mot de passe suffisent. */
export function RegisterPage() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const next = params.get("next");
  const target = next?.startsWith("/") && !next.startsWith("//") ? next : "/";
  return (
    <AccountForm
      title={t("Créer un compte")}
      intro={t("Choisissez un identifiant et un mot de passe pour gérer vos personnages.")}
      submitLabel={t("Créer mon compte")}
      onSubmit={async ({ username = "", email = "", password = "" }) => {
        await api.register({ username, email, password });
        await navigate(target);
      }}
      after={
        <AsideLink
          text={t("Déjà un compte ?")}
          to={`/login${next ? `?next=${encodeURIComponent(target)}` : ""}`}
          label={t("Se connecter")}
        />
      }
    >
      <NewAccountFields />
    </AccountForm>
  );
}

/** Vérifie le lien de réinitialisation avant d'afficher le formulaire. */
export async function resetLoader({ params }: LoaderFunctionArgs) {
  const token = params.token ?? "";
  try {
    const { name } = await api.checkReset(token);
    return { token, name };
  } catch {
    return { token, name: null };
  }
}

export function ResetPage() {
  const { token, name } = useLoaderData<typeof resetLoader>();
  const navigate = useNavigate();
  if (name === null) {
    return (
      <main className="mx-auto max-w-sm p-6 pt-16 text-center">
        <div className="fixed top-3 right-4 flex gap-2">
          <ThemeSwitch />
          <LanguageSwitch />
        </div>
        <h1 className="text-xl font-bold">{t("Lien expiré")}</h1>
        <p className="mt-2 text-sm text-ink-soft">
          {t(
            "Ce lien a déjà servi ou n'est plus valable. Demandez-en un nouveau à l'administrateur.",
          )}
        </p>
      </main>
    );
  }
  return (
    <AccountForm
      title={t("Nouveau mot de passe")}
      intro={t(
        "Choisissez un nouveau mot de passe pour le compte de {0}. Vos autres sessions seront fermées.",
        [name],
      )}
      submitLabel={t("Changer le mot de passe")}
      onSubmit={async ({ password = "" }) => {
        await api.resetPassword({ token, password });
        await navigate("/");
      }}
    >
      <Field
        label={t("Nouveau mot de passe")}
        name="password"
        type="password"
        autoComplete="new-password"
        hint={PASSWORD_HINT}
      />
    </AccountForm>
  );
}
