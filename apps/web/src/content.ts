/**
 * Chargement du contenu de jeu. Il est volumineux et change rarement : on ne
 * le demande qu'une fois par système, jusqu'à ce que le workshop le modifie.
 */
import type { Dnd5eContentEntry } from "@polymorphe/dnd5e";
import { api } from "./api.ts";

const cache = new Map<string, Promise<Dnd5eContentEntry[]>>();

/** Le contenu proposé à l'utilisateur, à sa révision courante. */
export function loadContent(systemId: string): Promise<Dnd5eContentEntry[]> {
  let pending = cache.get(systemId);
  if (!pending) {
    pending = api.content<Dnd5eContentEntry>(systemId);
    cache.set(systemId, pending);
    // Un échec n'est pas mémorisé : la prochaine visite retentera.
    pending.catch(() => cache.delete(systemId));
  }
  return pending;
}

/** Oublie le contenu d'un système : à appeler après une modification dans le workshop. */
export function invalidateContent(systemId: string): void {
  cache.delete(systemId);
}

/**
 * Le contenu dont une fiche a besoin : le contenu courant, plus les révisions
 * précises qu'elle utilise et qui n'en font plus partie (remplacées par une
 * version plus récente, ou archivées).
 */
export async function loadContentFor(
  systemId: string,
  refs: readonly { id: string; revision: number }[],
): Promise<{ current: Dnd5eContentEntry[]; extra: Dnd5eContentEntry[] }> {
  const current = await loadContent(systemId);
  const known = new Set(current.map((entry) => `${entry.id}@${entry.revision}`));
  const missing = refs.filter((ref) => !known.has(`${ref.id}@${ref.revision}`));
  const extra =
    missing.length === 0 ? [] : await api.resolveContent<Dnd5eContentEntry>(systemId, missing);
  return { current, extra };
}
