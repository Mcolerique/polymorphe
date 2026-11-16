/**
 * Contenu de jeu en base : synchronisation du contenu officiel et lecture.
 */
import { and, eq, or, sql } from "drizzle-orm";
import type { ContentEntry } from "@polymorphe/core";
import type { Database } from "./database.ts";
import { contentEntries, contentRevisions } from "./db/schema.ts";

/** Nombre de lignes par requête d'insertion. */
const BATCH = 200;

/**
 * Aligne le contenu officiel d'un système sur celui livré avec l'application.
 *
 * Appelé au démarrage. Contrairement au contenu du workshop, dont les
 * révisions sont immuables, le contenu officiel suit la version du code : une
 * révision existante est réécrite si sa conversion a changé.
 */
export async function syncSystemContent(
  db: Database,
  systemId: string,
  entries: readonly ContentEntry[],
): Promise<void> {
  for (let start = 0; start < entries.length; start += BATCH) {
    const batch = entries.slice(start, start + BATCH);
    await db
      .insert(contentEntries)
      .values(
        batch.map((entry) => ({
          systemId,
          id: entry.id,
          type: entry.type,
          ownerId: null,
          visibility: "system",
          currentRevision: entry.revision,
        })),
      )
      .onConflictDoUpdate({
        target: [contentEntries.systemId, contentEntries.id],
        set: { type: sql`excluded.type`, currentRevision: sql`excluded.current_revision` },
      });
    await db
      .insert(contentRevisions)
      .values(
        batch.map((entry) => ({
          systemId,
          entryId: entry.id,
          revision: entry.revision,
          name: entry.name,
          data: entry.data,
        })),
      )
      .onConflictDoUpdate({
        target: [contentRevisions.systemId, contentRevisions.entryId, contentRevisions.revision],
        set: { name: sql`excluded.name`, data: sql`excluded.data` },
      });
  }
}

/**
 * Contenu proposé à un utilisateur pour un système : le contenu officiel, le
 * contenu publié, et ses propres entrées privées. Chaque entrée est renvoyée à
 * sa révision courante.
 */
export async function listContent(
  db: Database,
  systemId: string,
  userId: string,
  type?: string,
): Promise<ContentEntry[]> {
  return db
    .select({
      id: contentEntries.id,
      revision: contentRevisions.revision,
      type: contentEntries.type,
      name: contentRevisions.name,
      data: contentRevisions.data,
    })
    .from(contentEntries)
    .innerJoin(
      contentRevisions,
      and(
        eq(contentRevisions.systemId, contentEntries.systemId),
        eq(contentRevisions.entryId, contentEntries.id),
        eq(contentRevisions.revision, contentEntries.currentRevision),
      ),
    )
    .where(
      and(
        eq(contentEntries.systemId, systemId),
        eq(contentEntries.archived, false),
        type ? eq(contentEntries.type, type) : undefined,
        or(
          eq(contentEntries.visibility, "system"),
          eq(contentEntries.visibility, "published"),
          eq(contentEntries.ownerId, userId),
        ),
      ),
    )
    .orderBy(contentEntries.type, contentEntries.id);
}
