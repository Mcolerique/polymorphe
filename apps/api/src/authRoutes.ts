/**
 * Routes de compte : premier lancement, connexion, inscription sur
 * invitation, mot de passe (changement, réinitialisation par lien), et
 * administration des invitations et des comptes.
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
  RESET_DAYS,
  SESSION_COOKIE,
  SESSION_DAYS,
  verifyPassword,
  type SessionUser,
} from "./auth.ts";
import { LOCAL_USER_ID, type Database } from "./database.ts";
import { invites, passwordResets, sessions, users } from "./db/schema.ts";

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

/** Le compte d'un lien de réinitialisation encore valable, s'il y en a un. */
async function findReset(db: Database, token: string) {
  const [reset] = await db
    .select({ name: users.name })
    .from(passwordResets)
    .innerJoin(users, eq(users.id, passwordResets.userId))
    .where(
      and(
        eq(passwordResets.tokenHash, hashToken(token)),
        isNull(passwordResets.usedAt),
        gt(passwordResets.expiresAt, new Date()),
        isNull(users.disabledAt),
      ),
    );
  return reset;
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
          // Dit seulement après un mot de passe juste : on ne révèle rien à qui devine.
          if (user.disabledAt) {
            return c.json(
              error("account-disabled", "Ce compte est désactivé. Voyez avec l'administrateur."),
              403,
            );
          }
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

      // Réinitialisation du mot de passe avec un lien créé par un admin.
      .get("/resets/:token", async (c) => {
        const reset = await findReset(db, c.req.param("token"));
        if (!reset) {
          return c.json(
            error("invalid-reset", "Ce lien de réinitialisation n'est plus valable."),
            404,
          );
        }
        // Le nom rassure sur le compte concerné ; l'e-mail n'est pas montré.
        return c.json({ name: reset.name });
      })

      .post(
        "/reset",
        validate(z.object({ token: z.string().min(1), password: passwordSchema })),
        async (c) => {
          const { token, password } = c.req.valid("json");
          const passwordHash = await hashPassword(password);
          const userId = await db.transaction(async (tx) => {
            // Le lien n'est consommé que s'il est encore valable : deux envois
            // simultanés ne peuvent pas réussir tous les deux.
            const [used] = await tx
              .update(passwordResets)
              .set({ usedAt: new Date() })
              .where(
                and(
                  eq(passwordResets.tokenHash, hashToken(token)),
                  isNull(passwordResets.usedAt),
                  gt(passwordResets.expiresAt, new Date()),
                ),
              )
              .returning({ userId: passwordResets.userId });
            // Pas besoin de vérifier ici que le compte est actif : le désactiver
            // supprime son lien en cours.
            if (!used) return undefined;
            await tx.update(users).set({ passwordHash }).where(eq(users.id, used.userId));
            // Toutes les sessions ouvertes avec l'ancien mot de passe sont fermées.
            await tx.delete(sessions).where(eq(sessions.userId, used.userId));
            return used.userId;
          });
          if (!userId) {
            return c.json(
              error("invalid-reset", "Ce lien de réinitialisation n'est plus valable."),
              400,
            );
          }
          setSessionCookie(c, await openSession(db, userId));
          return c.json({ ok: true });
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
            disabledAt: users.disabledAt,
            createdAt: users.createdAt,
          })
          .from(users)
          .where(isNotNull(users.email))
          .orderBy(users.createdAt);
        // Lien de réinitialisation en cours, pour l'afficher et pouvoir le révoquer.
        const pending = await db
          .select({ userId: passwordResets.userId, expiresAt: passwordResets.expiresAt })
          .from(passwordResets)
          .where(and(isNull(passwordResets.usedAt), gt(passwordResets.expiresAt, new Date())));
        const resets = new Map(pending.map((reset) => [reset.userId, reset.expiresAt]));
        return c.json({
          users: list.map((user) => ({ ...user, resetExpiresAt: resets.get(user.id) ?? null })),
        });
      })

      // Lien de réinitialisation du mot de passe d'un compte. Comme pour une
      // invitation, le jeton n'est renvoyé qu'une fois : l'admin le transmet
      // lui-même. Un nouveau lien remplace celui qui était en cours.
      .post("/users/:id/reset", zValidator("param", z.object({ id: z.uuid() })), async (c) => {
        const { id } = c.req.valid("param");
        const [user] = await db
          .select({ disabledAt: users.disabledAt })
          .from(users)
          .where(and(eq(users.id, id), isNotNull(users.email)));
        if (!user) return c.json(error("not-found", "Compte introuvable."), 404);
        if (user.disabledAt) {
          return c.json(error("account-disabled", "Réactivez d'abord ce compte."), 409);
        }
        const token = newToken();
        const reset = await db.transaction(async (tx) => {
          await tx
            .delete(passwordResets)
            .where(and(eq(passwordResets.userId, id), isNull(passwordResets.usedAt)));
          const [created] = await tx
            .insert(passwordResets)
            .values({
              tokenHash: hashToken(token),
              userId: id,
              createdBy: c.get("user")!.id,
              expiresAt: daysFromNow(RESET_DAYS),
            })
            .returning({ expiresAt: passwordResets.expiresAt });
          return created;
        });
        return c.json({ reset, token }, 201);
      })

      // Révoquer le lien en cours d'un compte.
      .delete("/users/:id/reset", zValidator("param", z.object({ id: z.uuid() })), async (c) => {
        await db
          .delete(passwordResets)
          .where(
            and(eq(passwordResets.userId, c.req.valid("param").id), isNull(passwordResets.usedAt)),
          );
        return c.json({ deleted: true });
      })

      // Désactiver ou réactiver un compte. Désactiver ferme ses sessions et
      // révoque son lien de réinitialisation ; rien n'est supprimé.
      .patch(
        "/users/:id",
        zValidator("param", z.object({ id: z.uuid() })),
        validate(z.object({ disabled: z.boolean() })),
        async (c) => {
          const { id } = c.req.valid("param");
          const { disabled } = c.req.valid("json");
          if (disabled && id === c.get("user")!.id) {
            return c.json(
              error("forbidden", "Vous ne pouvez pas désactiver votre propre compte."),
              400,
            );
          }
          const updated = await db.transaction(async (tx) => {
            const rows = await tx
              .update(users)
              .set({ disabledAt: disabled ? new Date() : null })
              .where(and(eq(users.id, id), isNotNull(users.email)))
              .returning({ id: users.id });
            if (rows.length > 0 && disabled) {
              await tx.delete(sessions).where(eq(sessions.userId, id));
              await tx
                .delete(passwordResets)
                .where(and(eq(passwordResets.userId, id), isNull(passwordResets.usedAt)));
            }
            return rows.length > 0;
          });
          if (!updated) return c.json(error("not-found", "Compte introuvable."), 404);
          return c.json({ disabled });
        },
      )
  );
}
