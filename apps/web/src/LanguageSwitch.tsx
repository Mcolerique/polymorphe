/**
 * Choix de la langue de l'interface : français ou anglais. Le changement
 * recharge la page (voir `translate.ts`) ; le navigateur prévient si une
 * modification n'est pas encore enregistrée.
 */
import { language, LANGUAGES, setLanguage, t, type Language } from "./translate.ts";
import { cx } from "./ui.tsx";

/** Libellé court et nom complet de chaque langue, dans sa propre langue. */
const NAMES: Record<Language, { short: string; long: string }> = {
  fr: { short: "FR", long: "Français" },
  en: { short: "EN", long: "English" },
};

export function LanguageSwitch({ className }: { className?: string }) {
  return (
    <div
      role="radiogroup"
      aria-label={t("Langue de l'interface")}
      className={cx(
        "flex overflow-hidden rounded-control border border-line-strong text-xs",
        className,
      )}
    >
      {LANGUAGES.map((code) => (
        <button
          key={code}
          type="button"
          role="radio"
          aria-checked={code === language}
          title={NAMES[code].long}
          lang={code}
          onClick={() => setLanguage(code)}
          className={cx(
            "px-2 py-0.5",
            code === language ? "bg-accent text-on-accent" : "bg-surface hover:bg-surface-2",
          )}
        >
          {NAMES[code].short}
        </button>
      ))}
    </div>
  );
}
