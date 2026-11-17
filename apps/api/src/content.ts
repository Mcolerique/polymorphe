/**
 * Contenu de jeu en base : synchronisation du contenu officiel et lecture.
 */
import { createHash } from "node:crypto";
import { and, eq, notInArray, or, sql } from "drizzle-orm";
import type { ContentEntry } from "@polymorphe/core";
import type { Database } from "./database.ts";
import { appMeta, contentEntries, contentRevisions } from "./db/schema.ts";

/** Nombre de lignes par requête d'insertion. */
const BATCH = 200;

/**
 * Aligne le contenu officiel d'un système sur celui livré avec l'application.
 *
 * Appelé au démarrage. Contrairement au contenu du workshop, dont les
 * révisions sont immuables, le contenu officiel suit la version du code : une
 * révision existante est réécrite si sa conversion a changé.
 *
 * Une empreinte du contenu est gardée en base : tant qu'elle ne change pas,
 * rien n'est écrit. Un démarrage ordinaire ne touche donc pas aux données, ce
 * qui le rend rapide et sans risque s'il est interrompu.
 *
 * @returns vrai si le contenu a été écrit, faux s'il était déjà à jour
 */
export async function syncSystemContent(
  db: Database,
  systemId: string,
  entries: readonly ContentEntry[],
): Promise<boolean> {
  const key = `content:${systemId}`;
  const fingerprint = createHash("sha256").update(JSON.stringify(entries)).digest("hex");
  const [stored] = await db.select().from(appMeta).where(eq(appMeta.key, key));
  if (stored?.value === fingerprint) return false;

  // Tout ou rien : une interruption ne laisse pas le contenu à moitié écrit.
  await db.transaction(async (tx) => {
    for (let start = 0; start < entries.length; start += BATCH) {
      const batch = entries.slice(start, start + BATCH);
      await tx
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
      await tx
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
    await tx
      .insert(appMeta)
      .values({ key, value: fingerprint })
      .onConflictDoUpdate({ target: appMeta.key, set: { value: fingerprint } });
  });
  return true;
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
  /** Types à laisser de côté : les fiches n'ont pas besoin des monstres. */
  excludeTypes: readonly string[] = [],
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
        excludeTypes.length > 0 ? notInArray(contentEntries.type, [...excludeTypes]) : undefined,
        or(
          eq(contentEntries.visibility, "system"),
          eq(contentEntries.visibility, "published"),
          eq(contentEntries.ownerId, userId),
        ),
      ),
    )
    .orderBy(contentEntries.type, contentEntries.id);
}
