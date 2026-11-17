/**
 * Routes de compte : premier lancement, connexion, inscription sur
 * invitation, mot de passe, et administration des invitations.
 */
import { zValidator } from "@hono/zod-validator";
import { and, desc, eq, gt, isNotNull, isNull, ne, TransactionRollbackError } from "drizzle-orm";
import { Hono, type Context } from "hono";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import { z } from "zod";
import {
  clearFailures,
  closeSession,
  daysFromNow,
  hashPassword,
  hashToken,
  INVITE_DAYS,
  isRateLimited,
  newToken,
  openSession,
  PASSWORD_MIN,
  recordFailure,
  SESSION_COOKIE,
  SESSION_DAYS,
  verifyPassword,
  type SessionUser,
} from "./auth.ts";
import { LOCAL_USER_ID, type Database } from "./database.ts";
import { invites, sessions, users } from "./db/schema.ts";

/** Variables posées par le middleware de session. */
export type AuthEnv = { Variables: { user: SessionUser | undefined } };

/** Corps d'erreur commun à toutes les routes. */
export const error = (code: string, message: string) => ({ error: { code, message } });

const emailSchema = z
  .email("Adresse e-mail invalide.")
  .max(200)
  .transform((email) => email.trim().toLowerCase());
const passwordSchema = z
  .string()
  .min(PASSWORD_MIN, `Le mot de passe doit faire au moins ${PASSWORD_MIN} caractères.`)
  .max(200);
const nameSchema = z.string().trim().min(1, "Indiquez un nom.").max(60);

/** Renvoie la première erreur de validation sous la forme commune. */
const validate = <Schema extends z.ZodType>(schema: Schema) =>
  zValidator("json", schema, (result, c) => {
    if (!result.success) {
      const message = result.error.issues[0]?.message ?? "Requête invalide.";
      return c.json(error("invalid-request", message), 400);
    }
  });

/**
 * Le cookie n'est marqué `Secure` que derrière HTTPS : en développement,
 * l'application tourne en HTTP sur localhost.
 */
function isHttps(c: Context): boolean {
  if (process.env.COOKIE_SECURE === "true") return true;
  return c.req.header("x-forwarded-proto") === "https" || new URL(c.req.url).protocol === "https:";
}

/** Pose le cookie de session. */
function setSessionCookie(c: Context, token: string): void {
  setCookie(c, SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "Lax",
    secure: isHttps(c),
    path: "/",
    maxAge: SESSION_DAYS * 24 * 60 * 60,
  });
}

/** Adresse du client, pour limiter les tentatives de connexion. */
function clientAddress(c: Context): string {
  return c.req.header("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
}

/** Indique si le premier compte reste à configurer. */
async function setupRequired(db: Database): Promise<boolean> {
  const [configured] = await db
    .select({ id: users.id })
    .from(users)
    .where(isNotNull(users.passwordHash))
    .limit(1);
  return !configured;
}

export function authRoutes(db: Database) {
  return (
    new Hono<AuthEnv>()
      // État de la session et du premier lancement.
      .get("/status", async (c) =>
        c.json({ user: c.get("user") ?? null, setupRequired: await setupRequired(db) }),
      )

      // Premier lancement : le compte d'origine, qui porte déjà les
      // personnages, reçoit un e-mail et un mot de passe et devient admin.
      .post(
        "/setup",
        validate(z.object({ name: nameSchema, email: emailSchema, password: passwordSchema })),
        async (c) => {
          const { name, email, password } = c.req.valid("json");
          // La condition sur le mot de passe rend l'opération sûre face à deux
          // demandes simultanées : une seule peut réussir.
          const updated = await db
            .update(users)
            .set({ name, email, passwordHash: await hashPassword(password), role: "admin" })
            .where(and(eq(users.id, LOCAL_USER_ID), isNull(users.passwordHash)))
            .returning({ id: users.id });
          if (updated.length === 0) {
            return c.json(error("already-configured", "Le premier compte existe déjà."), 409);
          }
          setSessionCookie(c, await openSession(db, LOCAL_USER_ID));
          return c.json({ ok: true });
        },
      )

      .post(
        "/login",
        validate(z.object({ email: emailSchema, password: z.string().max(200) })),
        async (c) => {
          const { email, password } = c.req.valid("json");
          const keys = [`email:${email}`, `ip:${clientAddress(c)}`];
          if (keys.some((key) => isRateLimited(key))) {
            return c.json(
              error("rate-limited", "Trop de tentatives. Réessayez dans un quart d'heure."),
              429,
            );
          }
          const [user] = await db.select().from(users).where(eq(users.email, email));
          const valid =
            Boolean(user?.passwordHash) && (await verifyPassword(password, user!.passwordHash!));
          if (!user || !valid) {
            for (const key of keys) recordFailure(key);
            // Même message que l'e-mail existe ou non : on ne révèle pas les comptes.
            return c.json(error("invalid-credentials", "E-mail ou mot de passe incorrect."), 401);
          }
          for (const key of keys) clearFailures(key);
          setSessionCookie(c, await openSession(db, user.id));
          return c.json({ ok: true });
        },
      )

      .post("/logout", async (c) => {
        const token = getCookie(c, SESSION_COOKIE);
        if (token) await closeSession(db, token);
        deleteCookie(c, SESSION_COOKIE, { path: "/" });
        return c.json({ ok: true });
      })

      // Inscription avec un lien d'invitation.
      .get("/invites/:token", async (c) => {
        const [invite] = await db
          .select({ note: invites.note })
          .from(invites)
          .where(
            and(
              eq(invites.tokenHash, hashToken(c.req.param("token"))),
              isNull(invites.usedAt),
              gt(invites.expiresAt, new Date()),
            ),
          );
        if (!invite) {
          return c.json(error("invalid-invite", "Ce lien d'invitation n'est plus valable."), 404);
        }
        return c.json({ valid: true });
      })

      .post(
        "/register",
        validate(
          z.object({
            token: z.string().min(1),
            name: nameSchema,
            email: emailSchema,
            password: passwordSchema,
          }),
        ),
        async (c) => {
          const { token, name, email, password } = c.req.valid("json");
          const passwordHash = await hashPassword(password);
          const result = await db
            .transaction(async (tx) => {
              const [taken] = await tx
                .select({ id: users.id })
                .from(users)
                .where(eq(users.email, email));
              if (taken) return "email-taken" as const;
              const [created] = await tx
                .insert(users)
                .values({ name, email, passwordHash, role: "user" })
                .returning({ id: users.id });
              if (!created) throw new Error("La création du compte n'a rien renvoyé");
              // L'invitation n'est consommée que si elle est encore valable :
              // sinon la transaction est annulée et le compte n'existe pas.
              const used = await tx
                .update(invites)
                .set({ usedAt: new Date(), usedBy: created.id })
                .where(
                  and(
                    eq(invites.tokenHash, hashToken(token)),
                    isNull(invites.usedAt),
                    gt(invites.expiresAt, new Date()),
                  ),
                )
                .returning({ id: invites.id });
              if (used.length === 0) {
                tx.rollback();
              }
              return created.id;
            })
            .catch((cause: unknown) => {
              // `rollback` lève une erreur dédiée : l'invitation n'était pas valable.
              if (cause instanceof TransactionRollbackError) return "invalid-invite" as const;
              throw cause;
            });
          if (result === "email-taken") {
            return c.json(error("email-taken", "Un compte utilise déjà cette adresse."), 409);
          }
          if (result === "invalid-invite") {
            return c.json(error("invalid-invite", "Ce lien d'invitation n'est plus valable."), 400);
          }
          setSessionCookie(c, await openSession(db, result));
          return c.json({ ok: true }, 201);
        },
      )

      // Changement de mot de passe : les autres sessions sont fermées.
      .post(
        "/password",
        validate(z.object({ current: z.string().max(200), next: passwordSchema })),
        async (c) => {
          const user = c.get("user");
          if (!user) return c.json(error("unauthenticated", "Connectez-vous d'abord."), 401);
          const { current, next } = c.req.valid("json");
          const [row] = await db.select().from(users).where(eq(users.id, user.id));
          if (!row?.passwordHash || !(await verifyPassword(current, row.passwordHash))) {
            return c.json(error("invalid-credentials", "Mot de passe actuel incorrect."), 400);
          }
          await db
            .update(users)
            .set({ passwordHash: await hashPassword(next) })
            .where(eq(users.id, user.id));
          const token = getCookie(c, SESSION_COOKIE);
          await db
            .delete(sessions)
            .where(
              and(
                eq(sessions.userId, user.id),
                token ? ne(sessions.tokenHash, hashToken(token)) : undefined,
              ),
            );
          return c.json({ ok: true });
        },
      )
  );
}

/** Routes d'administration, réservées aux admins. */
export function adminRoutes(db: Database) {
  return (
    new Hono<AuthEnv>()
      .use(async (c, next) => {
        if (c.get("user")?.role !== "admin") {
          return c.json(error("forbidden", "Réservé aux administrateurs."), 403);
        }
        await next();
      })

      .get("/invites", async (c) => {
        const list = await db
          .select({
            id: invites.id,
            note: invites.note,
            createdAt: invites.createdAt,
            expiresAt: invites.expiresAt,
            usedAt: invites.usedAt,
            usedBy: users.name,
          })
          .from(invites)
          .leftJoin(users, eq(users.id, invites.usedBy))
          .orderBy(desc(invites.createdAt));
        return c.json({ invites: list });
      })

      // Le jeton n'est renvoyé qu'une fois : la base n'en garde que l'empreinte.
      .post(
        "/invites",
        validate(z.object({ note: z.string().trim().max(100).default("") })),
        async (c) => {
          const token = newToken();
          const [invite] = await db
            .insert(invites)
            .values({
              tokenHash: hashToken(token),
              createdBy: c.get("user")!.id,
              note: c.req.valid("json").note,
              expiresAt: daysFromNow(INVITE_DAYS),
            })
            .returning({ id: invites.id, expiresAt: invites.expiresAt });
          return c.json({ invite, token }, 201);
        },
      )

      // Révoquer une invitation inutilisée la supprime.
      .delete("/invites/:id", zValidator("param", z.object({ id: z.uuid() })), async (c) => {
        const deleted = await db
          .delete(invites)
          .where(and(eq(invites.id, c.req.valid("param").id), isNull(invites.usedAt)))
          .returning({ id: invites.id });
        if (deleted.length === 0) {
          return c.json(error("not-found", "Invitation introuvable ou déjà utilisée."), 404);
        }
        return c.json({ deleted: true });
      })

      .get("/users", async (c) => {
        const list = await db
          .select({
            id: users.id,
            name: users.name,
            email: users.email,
            role: users.role,
            createdAt: users.createdAt,
          })
          .from(users)
          .where(isNotNull(users.email))
          .orderBy(users.createdAt);
        return c.json({ users: list });
      })
  );
}
