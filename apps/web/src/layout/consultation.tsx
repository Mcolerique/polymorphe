/**
 * Mode consultation : sur un écran de téléphone, la fiche se lit et seules les
 * valeurs de partie (PV, emplacements, inventaire, notes…) se modifient.
 *
 * - La largeur de l'écran décide : sous `md` (768 px), on est en consultation.
 * - L'utilisateur peut forcer le mode complet ; ce choix est mémorisé dans le
 *   navigateur, comme le thème.
 * - Le verrou passe par un contexte : les champs partagés de `ui.tsx` le
 *   lisent et s'affichent en lecture. Une zone de partie s'enveloppe dans
 *   `<Editable>` pour rester modifiable.
 */
import { createContext, useContext, useSyncExternalStore, type ReactNode } from "react";

/** Largeur sous laquelle l'écran est traité comme un téléphone (`md` de Tailwind). */
const NARROW_QUERY = "(max-width: 767.98px)";
const STORAGE_KEY = "polymorphe.fullMode";
const listeners = new Set<() => void>();

const media = typeof window === "undefined" ? undefined : window.matchMedia(NARROW_QUERY);

/** Le mode complet forcé, lu dans le navigateur. */
function storedFull(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY) === "1";
  } catch {
    // Stockage indisponible : la largeur décide seule.
    return false;
  }
}

let forcedFull = typeof window === "undefined" ? false : storedFull();

function notify(): void {
  for (const listener of listeners) listener();
}
media?.addEventListener("change", notify);

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Force (ou non) le mode complet sur un écran étroit, et le mémorise. */
export function setForcedFull(value: boolean): void {
  forcedFull = value;
  try {
    if (value) localStorage.setItem(STORAGE_KEY, "1");
    else localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Sans stockage, le choix vaut jusqu'au prochain chargement.
  }
  notify();
}

/**
 * État de l'écran :
 * - `narrow` : écran de téléphone ;
 * - `forcedFull` : le mode complet a été demandé ;
 * - `consultation` : les deux réunis, la fiche passe en lecture.
 */
export function useScreenMode(): { narrow: boolean; forcedFull: boolean; consultation: boolean } {
  const narrow = useSyncExternalStore(
    subscribe,
    () => Boolean(media?.matches),
    () => false,
  );
  const full = useSyncExternalStore(
    subscribe,
    () => forcedFull,
    () => false,
  );
  return { narrow, forcedFull: full, consultation: narrow && !full };
}

const LockContext = createContext(false);

/** Vrai quand le composant est dans une zone en lecture seule. */
export function useLocked(): boolean {
  return useContext(LockContext);
}

/** Verrouille ce qu'il contient quand `locked` est vrai. */
export function Lockable({ locked, children }: { locked: boolean; children: ReactNode }) {
  return <LockContext.Provider value={locked}>{children}</LockContext.Provider>;
}

/** Zone toujours modifiable, même en consultation : les valeurs de partie. */
export function Editable({ children }: { children: ReactNode }) {
  return <LockContext.Provider value={false}>{children}</LockContext.Provider>;
}
