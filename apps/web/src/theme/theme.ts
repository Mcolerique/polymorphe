/**
 * Mode clair ou sombre, et thème du jeu affiché.
 *
 * Le choix (système, clair ou sombre) est mémorisé dans le navigateur ; en
 * mode « système », la page suit le réglage de l'appareil, même s'il change
 * pendant la visite. Le résultat est posé sur <html> : `data-theme="dark"`
 * ou `"light"`, et `data-system` sur les pages d'un jeu (voir tokens.css).
 */
import { useEffect, useSyncExternalStore } from "react";

export const THEME_PREFERENCES = ["system", "light", "dark"] as const;
export type ThemePreference = (typeof THEME_PREFERENCES)[number];

const STORAGE_KEY = "polymorphe.theme";
const listeners = new Set<() => void>();

/** Le choix mémorisé ; « système » par défaut. */
function storedPreference(): ThemePreference {
  try {
    const value = localStorage.getItem(STORAGE_KEY);
    if (value === "light" || value === "dark" || value === "system") return value;
  } catch {
    // Stockage indisponible : on suit le système.
  }
  return "system";
}

let preference: ThemePreference = typeof window === "undefined" ? "system" : storedPreference();
const media =
  typeof window === "undefined" ? undefined : window.matchMedia("(prefers-color-scheme: dark)");

/** Applique le mode effectif à la page. */
function apply(): void {
  if (typeof document === "undefined") return;
  const dark = preference === "dark" || (preference === "system" && Boolean(media?.matches));
  document.documentElement.dataset.theme = dark ? "dark" : "light";
  syncThemeColor();
}

/**
 * Accorde la barre du système (téléphone, application installée) au fond de
 * la page : la couleur vient du jeton `--pm-page` du thème affiché, mode et
 * jeu compris. Les balises d'index.html ne donnent que la valeur de départ.
 */
function syncThemeColor(): void {
  const color = getComputedStyle(document.documentElement).getPropertyValue("--pm-page").trim();
  if (!color) return;
  for (const meta of document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')) {
    meta.content = color;
  }
}

apply();
media?.addEventListener("change", () => {
  if (preference === "system") apply();
});

/** Change le mode et le mémorise. */
export function setThemePreference(next: ThemePreference): void {
  preference = next;
  try {
    localStorage.setItem(STORAGE_KEY, next);
  } catch {
    // Sans stockage, le choix vaut jusqu'au prochain chargement.
  }
  apply();
  for (const listener of listeners) listener();
}

/** Le mode choisi, mis à jour quand il change. */
export function useThemePreference(): ThemePreference {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => preference,
    () => "system",
  );
}

/**
 * Active le thème d'un jeu tant que la page est affichée (fiche, assistant de
 * création) ; les autres pages reprennent le thème commun.
 */
export function useSystemTheme(systemId: string | undefined): void {
  useEffect(() => {
    // Pas de système (page d'un lien expiré…) : le thème par défaut.
    if (!systemId) return;
    document.documentElement.dataset.system = systemId;
    syncThemeColor();
    return () => {
      delete document.documentElement.dataset.system;
      syncThemeColor();
    };
  }, [systemId]);
}

/**
 * Force le mode clair tant que la page est affichée : une fiche à imprimer
 * sort sur papier blanc, quel que soit le mode choisi à l'écran. Le mode
 * choisi revient en quittant la page.
 */
export function useLightTheme(): void {
  useEffect(() => {
    document.documentElement.dataset.theme = "light";
    syncThemeColor();
    return apply;
  }, []);
}
