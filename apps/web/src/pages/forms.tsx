/**
 * Éléments communs aux formulaires de compte : champ étiqueté et envoi avec
 * affichage de l'erreur renvoyée par l'API.
 */
import { useId, useState, type FormEvent, type ReactNode } from "react";
import { ApiError } from "../api.ts";
import { Button, Card } from "../ui.tsx";
import { LanguageSwitch } from "../LanguageSwitch.tsx";
import { ThemeSwitch } from "../theme/ThemeSwitch.tsx";
import { t } from "../translate.ts";

export function Field({
  label,
  name,
  type = "text",
  autoComplete,
  hint,
  optional = false,
}: {
  label: string;
  name: string;
  type?: string;
  autoComplete?: string;
  hint?: string;
  /** Champ facultatif : peut rester vide. */
  optional?: boolean;
}) {
  // L'indication est hors du libellé, reliée au champ : le nom du champ reste
  // court pour les lecteurs d'écran, qui lisent l'indication ensuite.
  const hintId = useId();
  return (
    <div className="flex flex-col gap-1 text-sm">
      <label className="flex flex-col gap-1">
        <span className="font-medium">{label}</span>
        <input
          name={name}
          type={type}
          autoComplete={autoComplete}
          required={!optional}
          aria-describedby={hint ? hintId : undefined}
          className="rounded-field border border-line-strong px-2 py-1.5 focus:border-focus focus:outline-none"
        />
      </label>
      {hint && (
        <span id={hintId} className="text-xs text-muted">
          {hint}
        </span>
      )}
    </div>
  );
}

/**
 * Formulaire de compte : lit les champs, appelle `onSubmit` et affiche le
 * message d'erreur de l'API en cas d'échec.
 */
export function AccountForm({
  title,
  intro,
  submitLabel,
  onSubmit,
  children,
  publicPage = true,
  after,
}: {
  title: string;
  intro?: ReactNode;
  submitLabel: string;
  onSubmit(values: Record<string, string>): Promise<void>;
  children: ReactNode;
  /**
   * Page publique (connexion, inscription…) : sans barre de navigation, le
   * thème et la langue se choisissent ici. Faux pour « Mon compte », qui a
   * déjà la barre : les sélecteurs y apparaîtraient deux fois.
   */
  publicPage?: boolean;
  /** Contenu affiché sous le formulaire. */
  after?: ReactNode;
}) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const values = Object.fromEntries(
      [...new FormData(event.currentTarget)].map(([key, value]) => [key, String(value)]),
    );
    setBusy(true);
    setError("");
    try {
      await onSubmit(values);
    } catch (cause) {
      setError(
        cause instanceof ApiError
          ? cause.message
          : t("Le serveur ne répond pas. Réessayez plus tard."),
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="mx-auto max-w-sm p-6 pt-16">
      {/* Les pages publiques n'ont pas de barre de navigation : la langue se choisit ici. */}
      {publicPage && (
        <div className="fixed top-3 right-4 flex gap-2">
          <ThemeSwitch />
          <LanguageSwitch />
        </div>
      )}
      <Card className="p-5">
        <h1 className="mb-1 text-xl font-bold">{title}</h1>
        {intro && <div className="mb-4 text-sm text-ink-soft">{intro}</div>}
        <form onSubmit={submit} className="flex flex-col gap-3">
          {children}
          {error && (
            <p role="alert" className="text-sm text-danger">
              {error}
            </p>
          )}
          <Button variant="primary" type="submit" disabled={busy} className="py-1.5">
            {busy ? t("Un instant…") : submitLabel}
          </Button>
        </form>
      </Card>
      {after}
    </main>
  );
}
