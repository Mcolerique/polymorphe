/**
 * Application HTTP de l'API.
 *
 * Elle est séparée du démarrage du serveur (index.ts) pour pouvoir être testée
 * sans ouvrir de port. Les routes sont chaînées pour que leur type reste
 * exportable (`AppType`) ; pour l'instant le front utilise un client écrit à
 * la main.
 */
import { zValidator } from "@hono/zod-validator";
import { and, desc, eq, lte, sql } from "drizzle-orm";
import { Hono, type Context, type Next } from "hono";
import { compress } from "hono/compress";
import { getCookie } from "hono/cookie";
import { z } from "zod";
import { listContent } from "./content.ts";
import { readSession, SESSION_COOKIE } from "./auth.ts";
import { adminRoutes, authRoutes, error, type AuthEnv } from "./authRoutes.ts";
import { campaignRoutes } from "./campaignRoutes.ts";
import type { Database } from "./database.ts";
import { characterHistory, characters } from "./db/schema.ts";
import { systems } from "./systems.ts";
import { resolveRevisions, workshopRoutes } from "./workshopRoutes.ts";

/** Nombre de sauvegardes conservées par personnage. */
export const HISTORY_LIMIT = 20;

/** Variables des routes protégées : l'utilisateur connecté et son identifiant. */
type Env = AuthEnv & { Variables: { userId: string } };

/** Colonnes renvoyées pour un personnage complet. */
const characterColumns = {
  id: characters.id,
  systemId: characters.systemId,
  name: characters.name,
  revision: characters.revision,
  data: characters.data,
  updatedAt: characters.updatedAt,
};

/** Version inscrite dans un document de personnage (`schemaVersion`), 0 sans version lisible. */
function documentVersion(data: unknown): number {
  const version = (data as { schemaVersion?: unknown } | null | undefined)?.schemaVersion;
  return typeof version === "number" ? version : 0;
}

const idParam = zValidator("param", z.object({ id: z.uuid() }));

/** Refuse les requêtes sans session, et expose l'identifiant de l'utilisateur. */
const requireUser = async (c: Context<Env>, next: Next) => {
  const user = c.get("user");
  if (!user) return c.json(error("unauthenticated", "Connectez-vous d'abord."), 401);
  c.set("userId", user.id);
  await next();
};

export function createApp(db: Database) {
  /** Enregistre une sauvegarde dans l'historique et oublie les plus anciennes. */
  const remember = async (characterId: string, revision: number, data: unknown) => {
    await db.insert(characterHistory).values({ characterId, revision, data });
    await db
      .delete(characterHistory)
      .where(
        and(
          eq(characterHistory.characterId, characterId),
          lte(characterHistory.revision, revision - HISTORY_LIMIT),
        ),
      );
  };

  /**
   * Écrit un personnage si la révision citée est bien la dernière. La
   * condition est dans la requête elle-même : deux sauvegardes simultanées ne
   * peuvent pas réussir toutes les deux.
   */
  const save = async (
    id: string,
    userId: string,
    expectedRevision: number,
    name: string,
    data: unknown,
  ) => {
    const [saved] = await db
      .update(characters)
      .set({ name, data, revision: expectedRevision + 1, updatedAt: new Date() })
      .where(
        and(
          eq(characters.id, id),
          eq(characters.ownerId, userId),
          eq(characters.revision, expectedRevision),
        ),
      )
      .returning(characterColumns);
    if (saved) await remember(saved.id, saved.revision, saved.data);
    return saved;
  };

  /** Lit un personnage de l'utilisateur. */
  const find = async (id: string, userId: string) => {
    const [character] = await db
      .select(characterColumns)
      .from(characters)
      .where(and(eq(characters.id, id), eq(characters.ownerId, userId)));
    return character;
  };

  return (
    new Hono<Env>()
      // Les réponses de contenu pèsent plus d'un mégaoctet avant compression.
      .use(compress())
      // Protection contre les requêtes envoyées depuis un autre site : une
      // modification doit venir d'une page servie par l'application elle-même.
      .use(async (c, next) => {
        if (c.req.method !== "GET" && c.req.method !== "HEAD") {
          const origin = c.req.header("origin");
          const host = c.req.header("x-forwarded-host") ?? c.req.header("host");
          if (origin && host && new URL(origin).host !== host) {
            return c.json(error("forbidden", "Origine de la requête refusée."), 403);
          }
        }
        await next();
      })
      // Session : l'utilisateur connecté, s'il y en a un.
      .use(async (c, next) => {
        const token = getCookie(c, SESSION_COOKIE);
        c.set("user", token ? await readSession(db, token) : undefined);
        await next();
      })
      .route("/auth", authRoutes(db))
      .route("/admin", adminRoutes(db))
      // Tout ce qui suit demande d'être connecté.
      .use("/systems/*", requireUser)
      .use("/characters/*", requireUser)
      .use("/characters", requireUser)
      .use("/workshop/*", requireUser)
      .use("/campaigns/*", requireUser)
      .use("/campaigns", requireUser)
      .route("/workshop", workshopRoutes(db))
      .route("/campaigns", campaignRoutes(db))
      // Sonde de vie : utilisée par Docker et par le proxy pour savoir si l'API répond.
      .get("/health", (c) => c.json({ status: "ok" }))

      // ── Contenu ──
      .get(
        "/systems/:systemId/content",
        zValidator(
          "query",
          z.object({
            type: z.string().optional(),
            // Types à exclure, séparés par des virgules : `exclude=monster`.
            exclude: z.string().optional(),
          }),
        ),
        async (c) => {
          const systemId = c.req.param("systemId");
          if (!systems.has(systemId)) {
            return c.json(error("unknown-system", "Système de jeu inconnu."), 404);
          }
          const { type, exclude } = c.req.valid("query");
          const excluded = exclude?.split(",").filter(Boolean) ?? [];
          return c.json({
            entries: await listContent(db, systemId, c.get("userId"), type, excluded),
          });
        },
      )

      // Révisions précises utilisées par une fiche, même remplacées ou archivées depuis.
      .post(
        "/systems/:systemId/content/resolve",
        zValidator(
          "json",
          z.object({
            refs: z
              .array(z.object({ id: z.string().min(1), revision: z.number().int().positive() }))
              .max(500),
          }),
        ),
        async (c) => {
          const systemId = c.req.param("systemId");
          if (!systems.has(systemId)) {
            return c.json(error("unknown-system", "Système de jeu inconnu."), 404);
          }
          const entries = await resolveRevisions(
            db,
            systemId,
            c.get("userId"),
            c.req.valid("json").refs,
          );
          return c.json({ entries });
        },
      )

      // ── Personnages ──
      .get("/characters", async (c) => {
        const list = await db
          .select({
            id: characters.id,
            systemId: characters.systemId,
            name: characters.name,
            revision: characters.revision,
            updatedAt: characters.updatedAt,
            // Le portrait, pour les cartes de l'accueil ; le reste du document n'est pas lu.
            portrait: sql<string | null>`${characters.data}->'identity'->>'portrait'`,
          })
          .from(characters)
          .where(eq(characters.ownerId, c.get("userId")))
          .orderBy(desc(characters.updatedAt));
        return c.json({ characters: list });
      })

      // Création d'un personnage : vierge, déjà rempli par l'assistant de
      // création, ou importé d'un fichier.
      .post(
        "/characters",
        zValidator("json", z.object({ systemId: z.string(), data: z.unknown().optional() })),
        async (c) => {
          const body = c.req.valid("json");
          const system = systems.get(body.systemId);
          if (!system) return c.json(error("unknown-system", "Système de jeu inconnu."), 400);
          // Un document importé d'un fichier porte sa version : plus récente que
          // celle de ce serveur, le schéma la refuserait sans dire pourquoi.
          if (documentVersion(body.data) > system.schemaVersion) {
            return c.json(
              error("too-new", "Ce personnage vient d'une version plus récente de Polymorphe."),
              400,
            );
          }
          let data = system.create();
          if (body.data !== undefined) {
            const parsed = system.schema.safeParse(body.data);
            if (!parsed.success) {
              return c.json(
                {
                  ...error("invalid-character", "Personnage invalide."),
                  issues: parsed.error.issues,
                },
                400,
              );
            }
            data = parsed.data;
          }
          const [created] = await db
            .insert(characters)
            .values({
              ownerId: c.get("userId"),
              systemId: system.id,
              schemaVersion: system.schemaVersion,
              name: system.nameOf(data),
              data,
            })
            .returning(characterColumns);
          if (!created) throw new Error("La création du personnage n'a rien renvoyé");
          await remember(created.id, created.revision, created.data);
          return c.json({ character: created }, 201);
        },
      )

      .get("/characters/:id", idParam, async (c) => {
        const character = await find(c.req.valid("param").id, c.get("userId"));
        if (!character) return c.json(error("not-found", "Personnage introuvable."), 404);
        return c.json({ character });
      })

      .put(
        "/characters/:id",
        idParam,
        zValidator("json", z.object({ revision: z.number().int().positive(), data: z.unknown() })),
        async (c) => {
          const { id } = c.req.valid("param");
          const body = c.req.valid("json");
          const current = await find(id, c.get("userId"));
          if (!current) return c.json(error("not-found", "Personnage introuvable."), 404);

          const system = systems.get(current.systemId);
          if (!system) return c.json(error("unknown-system", "Système de jeu inconnu."), 400);
          const parsed = system.schema.safeParse(body.data);
          if (!parsed.success) {
            return c.json(
              {
                ...error("invalid-character", "Personnage invalide."),
                issues: parsed.error.issues,
              },
              400,
            );
          }

          const saved = await save(
            id,
            c.get("userId"),
            body.revision,
            system.nameOf(parsed.data),
            parsed.data,
          );
          if (!saved) {
            // La révision citée n'est plus la dernière : on renvoie l'état actuel
            // pour que le client puisse proposer de recharger.
            const latest = await find(id, c.get("userId"));
            return c.json(
              {
                ...error("conflict", "Le personnage a été modifié ailleurs."),
                character: latest ?? current,
              },
              409,
            );
          }
          return c.json({ character: saved });
        },
      )

      .delete("/characters/:id", idParam, async (c) => {
        const deleted = await db
          .delete(characters)
          .where(
            and(
              eq(characters.id, c.req.valid("param").id),
              eq(characters.ownerId, c.get("userId")),
            ),
          )
          .returning({ id: characters.id });
        if (deleted.length === 0) {
          return c.json(error("not-found", "Personnage introuvable."), 404);
        }
        return c.json({ deleted: true });
      })

      // ── Sauvegardes d'un personnage ──
      .get("/characters/:id/history", idParam, async (c) => {
        const { id } = c.req.valid("param");
        if (!(await find(id, c.get("userId")))) {
          return c.json(error("not-found", "Personnage introuvable."), 404);
        }
        const history = await db
          .select({ revision: characterHistory.revision, createdAt: characterHistory.createdAt })
          .from(characterHistory)
          .where(eq(characterHistory.characterId, id))
          .orderBy(desc(characterHistory.revision));
        return c.json({ history });
      })

      // Restaurer une sauvegarde en fait la nouvelle dernière version : rien n'est effacé.
      .post(
        "/characters/:id/history/:revision/restore",
        zValidator(
          "param",
          z.object({ id: z.uuid(), revision: z.coerce.number().int().positive() }),
        ),
        async (c) => {
          const { id, revision } = c.req.valid("param");
          const current = await find(id, c.get("userId"));
          if (!current) return c.json(error("not-found", "Personnage introuvable."), 404);
          const [entry] = await db
            .select({ data: characterHistory.data })
            .from(characterHistory)
            .where(
              and(eq(characterHistory.characterId, id), eq(characterHistory.revision, revision)),
            );
          if (!entry) return c.json(error("not-found", "Sauvegarde introuvable."), 404);

          // Une vieille sauvegarde peut ne plus respecter le format actuel.
          const system = systems.get(current.systemId);
          const parsed = system?.schema.safeParse(entry.data);
          if (!system || !parsed?.success) {
            return c.json(error("invalid-character", "Cette sauvegarde n'est plus lisible."), 400);
          }
          const saved = await save(
            id,
            c.get("userId"),
            current.revision,
            system.nameOf(parsed.data),
            parsed.data,
          );
          if (!saved) {
            return c.json(error("conflict", "Le personnage a été modifié ailleurs."), 409);
          }
          return c.json({ character: saved });
        },
      )
  );
}

/** Type des routes, pour un futur client généré à partir de l'API. */
export type AppType = ReturnType<typeof createApp>;
