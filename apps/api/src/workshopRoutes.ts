/**
 * Routes du workshop : le contenu créé et partagé par les joueurs.
 *
 * - Une entrée appartient à son auteur. Elle est privée ou publiée ; publiée,
 *   tout le monde la voit et peut l'utiliser.
 * - Chaque modification crée une révision. Les révisions ne changent plus :
 *   un personnage qui utilise la révision 2 garde la révision 2 tant que son
 *   joueur ne choisit pas de passer à la suivante.
 * - Archiver retire l'entrée des listes sans casser les fiches qui l'utilisent.
 *   L'auteur ou un admin peut archiver.
 */
import { randomBytes } from "node:crypto";
import { zValidator } from "@hono/zod-validator";
import { and, asc, eq, inArray, or } from "drizzle-orm";
import { Hono } from "hono";
import { z } from "zod";
import { localizedTextSchema } from "@polymorphe/core";
import { error, type AuthEnv } from "./authRoutes.ts";
import type { Database } from "./database.ts";
import { contentEntries, contentRevisions, users } from "./db/schema.ts";
import { systems } from "./systems.ts";

type Env = AuthEnv & { Variables: { userId: string } };

/** Retire accents et majuscules, pour comparer des noms. */
export function normalize(text: string): string {
  return text
    .normalize("NFD")
    .replaceAll(/\p{Diacritic}/gu, "")
    .toLowerCase();
}

/** Identifiant d'une nouvelle entrée : `item:anneau-de-lune-3f9a2c`. */
function newEntryId(type: string, name: string): string {
  const slug =
    normalize(name)
      .replaceAll(/[^a-z0-9]+/g, "-")
      .replaceAll(/^-|-$/g, "")
      .slice(0, 40) || "entree";
  return `${type}:${slug}-${randomBytes(3).toString("hex")}`;
}

const tagsSchema = z
  .array(z.string().trim().min(1).max(30))
  .max(10)
  .transform((tags) => [...new Set(tags.map((tag) => tag.toLowerCase()))]);

/** Ce qu'un auteur envoie pour créer ou réviser une entrée. */
const draftSchema = z.object({
  name: localizedTextSchema,
  data: z.unknown(),
  tags: tagsSchema.default([]),
});

/**
 * Écriture d'une valeur JSON aux clés triées : deux contenus identiques
 * s'écrivent pareil, quel que soit l'ordre de leurs clés (PostgreSQL ne garde
 * pas celui de l'envoi).
 */
function stableStringify(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(",")}]`;
  if (value && typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, item]) => item !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    return `{${entries.map(([key, item]) => `${JSON.stringify(key)}:${stableStringify(item)}`).join(",")}}`;
  }
  return JSON.stringify(value);
}

/** Nombre maximum d'entrées par import. */
const IMPORT_LIMIT = 500;

/** Ce que devient une entrée d'un pack importé. */
export type ImportStatus = "created" | "updated" | "unchanged" | "invalid";

/** Colonnes des métadonnées d'une entrée, communes aux listes et au détail. */
const metadata = {
  id: contentEntries.id,
  type: contentEntries.type,
  visibility: contentEntries.visibility,
  archived: contentEntries.archived,
  currentRevision: contentEntries.currentRevision,
  tags: contentEntries.tags,
  ownerId: contentEntries.ownerId,
  ownerName: users.name,
  updatedAt: contentEntries.updatedAt,
  name: contentRevisions.name,
};

export function workshopRoutes(db: Database) {
  /**
   * Condition de visibilité : le contenu officiel, le contenu publié, et les
   * entrées de l'utilisateur. Un admin voit aussi les entrées archivées des autres.
   */
  const visibleTo = (userId: string) =>
    or(
      eq(contentEntries.visibility, "system"),
      eq(contentEntries.visibility, "published"),
      eq(contentEntries.ownerId, userId),
    );

  /** Métadonnées d'une entrée visible, ou `undefined`. */
  const findEntry = async (systemId: string, id: string, userId: string) => {
    const [entry] = await db
      .select(metadata)
      .from(contentEntries)
      .innerJoin(
        contentRevisions,
        and(
          eq(contentRevisions.systemId, contentEntries.systemId),
          eq(contentRevisions.entryId, contentEntries.id),
          eq(contentRevisions.revision, contentEntries.currentRevision),
        ),
      )
      .leftJoin(users, eq(users.id, contentEntries.ownerId))
      .where(
        and(eq(contentEntries.systemId, systemId), eq(contentEntries.id, id), visibleTo(userId)),
      );
    return entry;
  };

  /** Valide une entrée avec le schéma du système ; renvoie l'entrée normalisée ou les erreurs. */
  const validateEntry = (
    systemId: string,
    entry: { type: string; id: string; revision: number; name: unknown; data: unknown },
  ) => {
    const system = systems.get(systemId);
    if (!system) return { ok: false as const, issues: [] };
    const parsed = system.contentSchema.safeParse(entry);
    return parsed.success
      ? { ok: true as const, entry: parsed.data }
      : { ok: false as const, issues: parsed.error.issues };
  };

  return (
    new Hono<Env>()
      // Le système doit exister.
      .use("/:systemId/*", async (c, next) => {
        if (!systems.has(c.req.param("systemId"))) {
          return c.json(error("unknown-system", "Système de jeu inconnu."), 404);
        }
        await next();
      })

      // Liste et recherche. `scope` : `community` (publié et à soi), `mine`,
      // ou `all` (contenu officiel compris, pour repérer les doublons).
      .get(
        "/:systemId/entries",
        zValidator(
          "query",
          z.object({
            type: z.string().optional(),
            q: z.string().max(100).optional(),
            scope: z.enum(["community", "mine", "all"]).default("community"),
            archived: z.enum(["true", "false"]).default("false"),
          }),
        ),
        async (c) => {
          const systemId = c.req.param("systemId");
          const userId = c.get("userId");
          const { type, q, scope, archived } = c.req.valid("query");
          const rows = await db
            .select(metadata)
            .from(contentEntries)
            .innerJoin(
              contentRevisions,
              and(
                eq(contentRevisions.systemId, contentEntries.systemId),
                eq(contentRevisions.entryId, contentEntries.id),
                eq(contentRevisions.revision, contentEntries.currentRevision),
              ),
            )
            .leftJoin(users, eq(users.id, contentEntries.ownerId))
            .where(
              and(
                eq(contentEntries.systemId, systemId),
                type ? eq(contentEntries.type, type) : undefined,
                eq(contentEntries.archived, archived === "true"),
                scope === "mine"
                  ? eq(contentEntries.ownerId, userId)
                  : scope === "community"
                    ? or(
                        eq(contentEntries.visibility, "published"),
                        eq(contentEntries.ownerId, userId),
                      )
                    : visibleTo(userId),
              ),
            )
            .orderBy(asc(contentEntries.type), asc(contentEntries.id));

          // Recherche sur les noms et les mots-clés, sans accents ni majuscules.
          const words = normalize(q ?? "")
            .split(/\s+/)
            .filter(Boolean);
          const matches = rows.filter((row) => {
            if (words.length === 0) return true;
            const text = normalize(`${row.name.fr ?? ""} ${row.name.en} ${row.tags.join(" ")}`);
            return words.every((word) => text.includes(word));
          });
          return c.json({
            entries: matches.slice(0, 200).map((row) => ({ ...row, mine: row.ownerId === userId })),
            total: matches.length,
          });
        },
      )

      // Détail d'une entrée : sa révision courante (ou celle demandée) et l'historique.
      .get(
        "/:systemId/entries/:id",
        zValidator("query", z.object({ revision: z.coerce.number().int().positive().optional() })),
        async (c) => {
          const systemId = c.req.param("systemId");
          const id = c.req.param("id");
          const userId = c.get("userId");
          const entry = await findEntry(systemId, id, userId);
          if (!entry) return c.json(error("not-found", "Contenu introuvable."), 404);
          const revisions = await db
            .select({
              revision: contentRevisions.revision,
              name: contentRevisions.name,
              data: contentRevisions.data,
              createdAt: contentRevisions.createdAt,
            })
            .from(contentRevisions)
            .where(and(eq(contentRevisions.systemId, systemId), eq(contentRevisions.entryId, id)))
            .orderBy(asc(contentRevisions.revision));
          const wanted = c.req.valid("query").revision ?? entry.currentRevision;
          const shown = revisions.find((revision) => revision.revision === wanted);
          if (!shown) return c.json(error("not-found", "Révision introuvable."), 404);
          return c.json({
            entry: {
              ...entry,
              mine: entry.ownerId === userId,
              revision: shown.revision,
              name: shown.name,
              data: shown.data,
            },
            revisions: revisions.map(({ revision, createdAt }) => ({ revision, createdAt })),
          });
        },
      )

      // Création : révision 1, privée par défaut.
      .post(
        "/:systemId/entries",
        zValidator(
          "json",
          draftSchema.extend({
            type: z.string(),
            visibility: z.enum(["private", "published"]).default("private"),
          }),
        ),
        async (c) => {
          const systemId = c.req.param("systemId");
          const body = c.req.valid("json");
          if (!systems.get(systemId)!.workshopTypes.includes(body.type)) {
            return c.json(error("invalid-type", "Ce type de contenu ne se crée pas ici."), 400);
          }
          const id = newEntryId(body.type, body.name.fr ?? body.name.en);
          const result = validateEntry(systemId, { ...body, id, revision: 1 });
          if (!result.ok) {
            return c.json(
              { ...error("invalid-entry", "Contenu invalide."), issues: result.issues },
              400,
            );
          }
          await db.transaction(async (tx) => {
            await tx.insert(contentEntries).values({
              systemId,
              id,
              type: body.type,
              ownerId: c.get("userId"),
              visibility: body.visibility,
              currentRevision: 1,
              tags: body.tags,
            });
            await tx.insert(contentRevisions).values({
              systemId,
              entryId: id,
              revision: 1,
              name: result.entry.name,
              data: result.entry.data,
            });
          });
          return c.json({ entry: await findEntry(systemId, id, c.get("userId")) }, 201);
        },
      )

      // Import d'un pack : plusieurs entrées d'un coup, pour l'utilisateur.
      // Une entrée du pack qui porte le type et le nom d'une entrée de
      // l'utilisateur la met à jour (nouvelle révision si elle a changé) : on
      // peut corriger son pack et le réimporter. Avec `dryRun`, rien n'est
      // écrit : la réponse dit seulement ce qui se passerait. Une seule entrée
      // invalide bloque tout l'import.
      .post(
        "/:systemId/import",
        zValidator(
          "json",
          z.object({
            entries: z
              .array(draftSchema.extend({ type: z.string() }))
              .min(1)
              .max(IMPORT_LIMIT),
            visibility: z.enum(["private", "published"]).default("published"),
            dryRun: z.boolean().default(false),
          }),
        ),
        async (c) => {
          const systemId = c.req.param("systemId");
          const userId = c.get("userId");
          const system = systems.get(systemId)!;
          const { entries, visibility, dryRun } = c.req.valid("json");

          // Les entrées de l'utilisateur, à leur révision courante, par type et nom.
          const owned = await db
            .select({
              id: contentEntries.id,
              type: contentEntries.type,
              currentRevision: contentEntries.currentRevision,
              tags: contentEntries.tags,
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
            .where(and(eq(contentEntries.systemId, systemId), eq(contentEntries.ownerId, userId)));
          const keyOf = (type: string, name: { en: string; fr?: string }) =>
            `${type}|${normalize((name.fr ?? name.en).trim())}`;
          const existing = new Map(owned.map((row) => [keyOf(row.type, row.name), row]));

          const seen = new Set<string>();
          const plan = entries.map((draft, index) => {
            const label = draft.name.fr ?? draft.name.en;
            const base = { index, type: draft.type, name: label };
            if (!system.workshopTypes.includes(draft.type)) {
              return {
                ...base,
                status: "invalid" as const,
                issues: [{ path: ["type"], message: "Ce type de contenu ne se crée pas ici." }],
              };
            }
            const key = keyOf(draft.type, draft.name);
            if (seen.has(key)) {
              return {
                ...base,
                status: "invalid" as const,
                issues: [{ path: ["name"], message: "Nom déjà utilisé plus haut dans le pack." }],
              };
            }
            seen.add(key);
            const match = existing.get(key);
            const id = match?.id ?? newEntryId(draft.type, label);
            const revision = (match?.currentRevision ?? 0) + 1;
            const result = validateEntry(systemId, { ...draft, id, revision });
            if (!result.ok) {
              return {
                ...base,
                status: "invalid" as const,
                issues: result.issues.map((issue) => ({
                  path: issue.path.map(String),
                  message: issue.message,
                })),
              };
            }
            // `name` du rapport reste le libellé ; le nom localisé part dans `localized`.
            const { name: localized, data } = result.entry;
            if (!match) {
              return { ...base, status: "created" as const, id, localized, data, draft };
            }
            const same =
              stableStringify(match.name) === stableStringify(localized) &&
              stableStringify(match.data) === stableStringify(data) &&
              stableStringify(match.tags) === stableStringify(draft.tags);
            return {
              ...base,
              status: same ? ("unchanged" as const) : ("updated" as const),
              id,
              revision,
              localized,
              data,
              draft,
            };
          });

          const report = plan.map(({ index, type, name, status, ...rest }) => ({
            index,
            type,
            name,
            status,
            ...("id" in rest && { id: rest.id }),
            ...("issues" in rest && { issues: rest.issues }),
          }));
          const invalid = plan.some((item) => item.status === "invalid");
          if (dryRun || invalid) {
            return c.json(
              invalid
                ? { ...error("invalid-pack", "Le pack contient des erreurs."), report }
                : { report },
              invalid ? 400 : 200,
            );
          }

          await db.transaction(async (tx) => {
            for (const item of plan) {
              if (item.status === "created") {
                await tx.insert(contentEntries).values({
                  systemId,
                  id: item.id,
                  type: item.type,
                  ownerId: userId,
                  visibility,
                  currentRevision: 1,
                  tags: item.draft.tags,
                });
                await tx.insert(contentRevisions).values({
                  systemId,
                  entryId: item.id,
                  revision: 1,
                  name: item.localized,
                  data: item.data,
                });
              } else if (item.status === "updated") {
                await tx.insert(contentRevisions).values({
                  systemId,
                  entryId: item.id,
                  revision: item.revision,
                  name: item.localized,
                  data: item.data,
                });
                await tx
                  .update(contentEntries)
                  .set({
                    currentRevision: item.revision,
                    tags: item.draft.tags,
                    updatedAt: new Date(),
                  })
                  .where(
                    and(eq(contentEntries.systemId, systemId), eq(contentEntries.id, item.id)),
                  );
              }
            }
          });
          return c.json({ report });
        },
      )

      // Modification : une nouvelle révision, par l'auteur seulement.
      .put("/:systemId/entries/:id", zValidator("json", draftSchema), async (c) => {
        const systemId = c.req.param("systemId");
        const id = c.req.param("id");
        const userId = c.get("userId");
        const entry = await findEntry(systemId, id, userId);
        if (!entry) return c.json(error("not-found", "Contenu introuvable."), 404);
        if (entry.ownerId !== userId) {
          return c.json(error("forbidden", "Seul l'auteur peut modifier ce contenu."), 403);
        }
        const body = c.req.valid("json");
        const revision = entry.currentRevision + 1;
        const result = validateEntry(systemId, { type: entry.type, id, revision, ...body });
        if (!result.ok) {
          return c.json(
            { ...error("invalid-entry", "Contenu invalide."), issues: result.issues },
            400,
          );
        }
        await db.transaction(async (tx) => {
          await tx.insert(contentRevisions).values({
            systemId,
            entryId: id,
            revision,
            name: result.entry.name,
            data: result.entry.data,
          });
          await tx
            .update(contentEntries)
            .set({ currentRevision: revision, tags: body.tags, updatedAt: new Date() })
            .where(and(eq(contentEntries.systemId, systemId), eq(contentEntries.id, id)));
        });
        return c.json({ entry: await findEntry(systemId, id, userId) });
      })

      // Publier ou repasser en privé : par l'auteur.
      .post(
        "/:systemId/entries/:id/visibility",
        zValidator("json", z.object({ visibility: z.enum(["private", "published"]) })),
        async (c) => {
          const systemId = c.req.param("systemId");
          const id = c.req.param("id");
          const userId = c.get("userId");
          const entry = await findEntry(systemId, id, userId);
          if (!entry) return c.json(error("not-found", "Contenu introuvable."), 404);
          if (entry.ownerId !== userId) {
            return c.json(error("forbidden", "Seul l'auteur peut publier ce contenu."), 403);
          }
          await db
            .update(contentEntries)
            .set({ visibility: c.req.valid("json").visibility, updatedAt: new Date() })
            .where(and(eq(contentEntries.systemId, systemId), eq(contentEntries.id, id)));
          return c.json({ entry: await findEntry(systemId, id, userId) });
        },
      )

      // Archiver ou restaurer : par l'auteur ou un admin.
      .post(
        "/:systemId/entries/:id/archive",
        zValidator("json", z.object({ archived: z.boolean() })),
        async (c) => {
          const systemId = c.req.param("systemId");
          const id = c.req.param("id");
          const user = c.get("user")!;
          const entry = await findEntry(systemId, id, user.id);
          if (!entry || entry.visibility === "system") {
            return c.json(error("not-found", "Contenu introuvable."), 404);
          }
          if (entry.ownerId !== user.id && user.role !== "admin") {
            return c.json(error("forbidden", "Seul l'auteur ou un admin peut archiver."), 403);
          }
          await db
            .update(contentEntries)
            .set({ archived: c.req.valid("json").archived, updatedAt: new Date() })
            .where(and(eq(contentEntries.systemId, systemId), eq(contentEntries.id, id)));
          return c.json({ entry: await findEntry(systemId, id, user.id) });
        },
      )
  );
}

/**
 * Retrouve des révisions précises, pour une fiche qui les utilise : même
 * archivées ou remplacées depuis, elles restent lisibles.
 */
export async function resolveRevisions(
  db: Database,
  systemId: string,
  userId: string,
  refs: readonly { id: string; revision: number }[],
) {
  if (refs.length === 0) return [];
  const ids = [...new Set(refs.map((ref) => ref.id))];
  const rows = await db
    .select({
      id: contentRevisions.entryId,
      revision: contentRevisions.revision,
      type: contentEntries.type,
      name: contentRevisions.name,
      data: contentRevisions.data,
    })
    .from(contentRevisions)
    .innerJoin(
      contentEntries,
      and(
        eq(contentEntries.systemId, contentRevisions.systemId),
        eq(contentEntries.id, contentRevisions.entryId),
      ),
    )
    .where(
      and(
        eq(contentRevisions.systemId, systemId),
        inArray(contentRevisions.entryId, ids),
        or(
          eq(contentEntries.visibility, "system"),
          eq(contentEntries.visibility, "published"),
          eq(contentEntries.ownerId, userId),
        ),
      ),
    );
  const wanted = new Set(refs.map((ref) => `${ref.id}@${ref.revision}`));
  return rows.filter((row) => wanted.has(`${row.id}@${row.revision}`));
}
