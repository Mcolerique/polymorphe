/**
 * Chargement du contenu de jeu. Il est volumineux et change rarement : on ne
 * le demande qu'une fois par système, jusqu'à ce que le workshop le modifie.
 */
import type { ContentEntry } from "@polymorphe/core";
import type { Dnd5eContentEntry } from "@polymorphe/dnd5e";
import { api } from "./api.ts";

const cache = new Map<string, Promise<ContentEntry[]>>();

/**
 * Le contenu proposé à l'utilisateur, à sa révision courante. Le type des
 * entrées est celui du système demandé (D&D 5e par défaut).
 */
export function loadContent<Entry extends ContentEntry = Dnd5eContentEntry>(
  systemId: string,
): Promise<Entry[]> {
  let pending = cache.get(systemId) as Promise<Entry[]> | undefined;
  if (!pending) {
    pending = api.content<Entry>(systemId);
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
export async function loadContentFor<Entry extends ContentEntry = Dnd5eContentEntry>(
  systemId: string,
  refs: readonly { id: string; revision: number }[],
): Promise<{ current: Entry[]; extra: Entry[] }> {
  const current = await loadContent<Entry>(systemId);
  const known = new Set(current.map((entry) => `${entry.id}@${entry.revision}`));
  const missing = refs.filter((ref) => !known.has(`${ref.id}@${ref.revision}`));
  const extra = missing.length === 0 ? [] : await api.resolveContent<Entry>(systemId, missing);
  return { current, extra };
}
