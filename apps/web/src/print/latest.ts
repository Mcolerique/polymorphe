/**
 * Recherche du contenu pour les fiches à imprimer : comme sur la fiche, une
 * entrée se retrouve par son identifiant, à sa révision la plus récente.
 */
import type { ContentEntry } from "@polymorphe/core";

/**
 * Index des entrées par identifiant, à leur révision la plus récente.
 * `entries` est le contenu courant, `extra` les révisions anciennes ou
 * archivées que le personnage utilise encore.
 */
export function latestById<Entry extends ContentEntry>(
  entries: readonly Entry[],
  extra: readonly Entry[],
): Map<string, Entry> {
  const latest = new Map<string, Entry>();
  for (const entry of [...entries, ...extra]) {
    const known = latest.get(entry.id);
    if (!known || entry.revision > known.revision) latest.set(entry.id, entry);
  }
  return latest;
}
