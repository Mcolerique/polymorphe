/**
 * Historique annuler / rétablir.
 *
 * Générique : il garde des états successifs sans savoir ce qu'ils contiennent.
 * Les états doivent être immuables (une modification produit un nouvel objet),
 * ce que garantissent les `reduce` des systèmes de jeu. Les états voisins
 * partagent alors presque toute leur mémoire.
 */

/** Un état courant, ce qui le précède et ce qui a été annulé. */
export type History<State> = {
  /** États antérieurs, du plus ancien au plus récent. */
  past: readonly State[];
  present: State;
  /** États annulés, du plus proche au plus lointain. */
  future: readonly State[];
};

/** Nombre d'états antérieurs conservés par défaut. */
export const DEFAULT_HISTORY_LIMIT = 100;

/** Démarre un historique sur un état initial. */
export function createHistory<State>(present: State): History<State> {
  return { past: [], present, future: [] };
}

/**
 * Enregistre un nouvel état. Ce qui avait été annulé ne peut plus être rétabli.
 * Un état identique au courant (même objet) ne crée pas d'entrée.
 */
export function record<State>(
  history: History<State>,
  next: State,
  limit: number = DEFAULT_HISTORY_LIMIT,
): History<State> {
  if (next === history.present) return history;
  const past = [...history.past, history.present];
  // Au-delà de la limite, les états les plus anciens sont oubliés.
  return { past: past.slice(Math.max(0, past.length - limit)), present: next, future: [] };
}

export function canUndo(history: History<unknown>): boolean {
  return history.past.length > 0;
}

export function canRedo(history: History<unknown>): boolean {
  return history.future.length > 0;
}

/** Revient à l'état précédent. Sans effet s'il n'y en a pas. */
export function undo<State>(history: History<State>): History<State> {
  const previous = history.past.at(-1);
  if (previous === undefined) return history;
  return {
    past: history.past.slice(0, -1),
    present: previous,
    future: [history.present, ...history.future],
  };
}

/** Rétablit le dernier état annulé. Sans effet s'il n'y en a pas. */
export function redo<State>(history: History<State>): History<State> {
  const [next, ...future] = history.future;
  if (next === undefined) return history;
  return { past: [...history.past, history.present], present: next, future };
}
