/**
 * Choix du mode d'affichage : comme le système, clair ou sombre. Trois
 * boutons à icône, à côté du choix de la langue.
 */
import { t } from "../translate.ts";
import { cx } from "../ui.tsx";
import { setThemePreference, useThemePreference, type ThemePreference } from "./theme.ts";

/** Icône de chaque mode, en trait, couleur du texte. */
function Icon({ mode }: { mode: ThemePreference }) {
  const common = {
    width: 16,
    height: 16,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 2,
    "aria-hidden": true,
  } as const;
  if (mode === "light") {
    return (
      <svg {...common}>
        <circle cx="12" cy="12" r="4" />
        <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
      </svg>
    );
  }
  if (mode === "dark") {
    return (
      <svg {...common}>
        <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />
      </svg>
    );
  }
  return (
    <svg {...common}>
      <rect x="3" y="4" width="18" height="12" rx="2" />
      <path d="M8 20h8M12 16v4" />
    </svg>
  );
}

const LABELS: Record<ThemePreference, string> = {
  system: t("Comme le système"),
  light: t("Clair"),
  dark: t("Sombre"),
};

export function ThemeSwitch({ className }: { className?: string }) {
  const current = useThemePreference();
  return (
    <div
      role="radiogroup"
      aria-label={t("Thème d'affichage")}
      className={cx("flex overflow-hidden rounded-control border border-line-strong", className)}
    >
      {(["system", "light", "dark"] as const).map((mode) => (
        <button
          key={mode}
          type="button"
          role="radio"
          aria-checked={mode === current}
          aria-label={LABELS[mode]}
          title={LABELS[mode]}
          onClick={() => setThemePreference(mode)}
          className={cx(
            "flex h-7 w-8 items-center justify-center",
            mode === current ? "bg-accent text-on-accent" : "text-muted hover:bg-surface-2",
          )}
        >
          <Icon mode={mode} />
        </button>
      ))}
    </div>
  );
}
