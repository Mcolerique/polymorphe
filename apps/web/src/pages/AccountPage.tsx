import { useState } from "react";
import { useSessionUser } from "../session.tsx";
import { api } from "../api.ts";
import { AccountForm, Field } from "./forms.tsx";
import { t } from "../translate.ts";

/** Page « Mon compte » : changement de mot de passe. */
export function AccountPage() {
  const user = useSessionUser();
  const [done, setDone] = useState(false);
  return (
    <AccountForm
      title={t("Mon compte")}
      intro={
        <>
          <p>
            {t("Connecté en tant que")} {user.name} ({user.email}).
          </p>
          {done && (
            <p className="mt-2 text-green-700" role="status">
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
