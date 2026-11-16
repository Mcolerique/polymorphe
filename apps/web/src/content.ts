/**
 * Chargement du contenu de jeu. Il est volumineux et ne change pas pendant la
 * session : on ne le demande qu'une fois par système.
 */
import type { Dnd5eContentEntry } from "@polymorphe/dnd5e";
import { api } from "./api.ts";

const cache = new Map<string, Promise<Dnd5eContentEntry[]>>();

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
