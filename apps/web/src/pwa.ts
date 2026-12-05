/**
 * Application installable (PWA) : enregistre le service worker (`public/sw.js`)
 * et retient la proposition d'installation du navigateur, pour l'offrir depuis
 * « Mon compte ».
 *
 * En développement, pas de service worker : il garderait en cache des
 * fichiers que Vite modifie à chaque enregistrement.
 */
import { useSyncExternalStore } from "react";

/** Événement `beforeinstallprompt` (Chrome, Edge, Android), absent des types du DOM. */
type InstallPromptEvent = Event & {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

let installPrompt: InstallPromptEvent | null = null;
const listeners = new Set<() => void>();

function notify(): void {
  for (const listener of listeners) listener();
}

if (typeof window !== "undefined") {
  if (import.meta.env.PROD && "serviceWorker" in navigator) {
    window.addEventListener("load", () => {
      // Un échec (navigation privée, navigateur ancien) laisse le site utilisable.
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    });
  }
  // Le navigateur propose l'installation : on garde l'événement pour plus tard
  // au lieu de laisser sa bannière s'afficher au milieu d'une fiche.
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    installPrompt = event as InstallPromptEvent;
    notify();
  });
  window.addEventListener("appinstalled", () => {
    installPrompt = null;
    notify();
  });
}

/**
 * Proposition d'installation, quand le navigateur en offre une (pas sur
 * iPhone, où l'on passe par « Partager → Sur l'écran d'accueil »).
 * Renvoie `null` sinon, ou si le site est déjà installé.
 */
export function useInstallPrompt(): (() => Promise<void>) | null {
  const prompt = useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => installPrompt,
    () => null,
  );
  if (!prompt) return null;
  return async () => {
    await prompt.prompt();
    await prompt.userChoice;
    // Une proposition ne sert qu'une fois.
    installPrompt = null;
    notify();
  };
}
