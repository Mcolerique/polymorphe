import { useState } from "react";
import { Link } from "react-router";
import { LogoutButton, useSessionUser } from "../session.tsx";
import { useScreenMode } from "../layout/consultation.tsx";
import { LanguageSwitch } from "../LanguageSwitch.tsx";
import { ThemeSwitch } from "../theme/ThemeSwitch.tsx";
import { useInstallPrompt } from "../pwa.ts";
import { Button, Card } from "../ui.tsx";
import { api } from "../api.ts";
import { AccountForm, Field } from "./forms.tsx";
import { t } from "../translate.ts";

/**
 * Page « Mon compte » : changement de mot de passe, puis l'administration (pour
 * les admins) et la déconnexion. Sur téléphone, où la barre est allégée, le
 * thème et la langue se choisissent aussi ici.
 */
export function AccountPage() {
  const user = useSessionUser();
  const [done, setDone] = useState(false);
  const { narrow } = useScreenMode();
  const install = useInstallPrompt();
  return (
    <AccountForm
      title={t("Mon compte")}
      publicPage={false}
      after={
        <Card className="mt-4 flex flex-col items-start gap-3 p-5 text-sm">
          {narrow && (
            <div className="flex flex-wrap items-center gap-2">
              <ThemeSwitch />
              <LanguageSwitch />
            </div>
          )}
          {user.role === "admin" && (
            <Link to="/admin" className="underline hover:text-ink">
              {t("Administration")}
            </Link>
          )}
          {/* Proposée seulement quand le navigateur sait installer le site. */}
          {install && (
            <Button onClick={() => void install()}>{t("Installer l'application")}</Button>
          )}
          <LogoutButton className="-ml-2.5" />
        </Card>
      }
      intro={
        <>
          <p>
            {user.email
              ? t("Connecté en tant que {0} ({1}).", [user.name, user.email])
              : t("Connecté en tant que {0}.", [user.name])}
          </p>
          {done && (
            <p className="mt-2 text-good" role="status">
              {t("Mot de passe changé. Vos autres sessions ont été fermées.")}
            </p>
          )}
        </>
      }
      submitLabel={t("Changer le mot de passe")}
      onSubmit={async ({ current = "", next = "" }) => {
        await api.changePassword({ current, next });
        setDone(true);
      }}
    >
      <Field
        label={t("Mot de passe actuel")}
        name="current"
        type="password"
        autoComplete="current-password"
      />
      <Field
        label={t("Nouveau mot de passe")}
        name="next"
        type="password"
        autoComplete="new-password"
        hint={t("Au moins 10 caractères.")}
      />
    </AccountForm>
  );
}
