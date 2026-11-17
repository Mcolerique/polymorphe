import { useState } from "react";
import { useSessionUser } from "../session.tsx";
import { api } from "../api.ts";
import { AccountForm, Field } from "./forms.tsx";

/** Page « Mon compte » : changement de mot de passe. */
export function AccountPage() {
  const user = useSessionUser();
  const [done, setDone] = useState(false);
  return (
    <AccountForm
      title="Mon compte"
      intro={
        <>
          <p>
            Connecté en tant que {user.name} ({user.email}).
          </p>
          {done && (
            <p className="mt-2 text-green-700" role="status">
              Mot de passe changé. Vos autres sessions ont été fermées.
            </p>
          )}
        </>
      }
      submitLabel="Changer le mot de passe"
      onSubmit={async ({ current = "", next = "" }) => {
        await api.changePassword({ current, next });
        setDone(true);
      }}
    >
      <Field
        label="Mot de passe actuel"
        name="current"
        type="password"
        autoComplete="current-password"
      />
      <Field
        label="Nouveau mot de passe"
        name="next"
        type="password"
        autoComplete="new-password"
        hint="Au moins 10 caractères."
      />
    </AccountForm>
  );
}
