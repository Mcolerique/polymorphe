/**
 * Authentification : mots de passe et sessions.
 *
 * Volontairement simple, pour une cinquantaine d'amis au plus :
 * - mots de passe hachés avec scrypt (fourni par Node, sans dépendance) ;
 * - sessions par jeton aléatoire dans un cookie `HttpOnly`, dont seule
 *   l'empreinte est stockée ;
 * - inscription ouverte à tous, avec un identifiant et un mot de passe ;
 *   l'admin peut bannir un compte.
 */
import { createHash, randomBytes, scrypt as scryptCallback, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { and, eq, gt, lt } from "drizzle-orm";
import type { Database } from "./database.ts";
import { sessions, users } from "./db/schema.ts";

const scrypt = promisify(scryptCallback) as (
  password: string,
  salt: Buffer,
  length: number,
  options: { N: number; r: number; p: number; maxmem: number },
) => Promise<Buffer>;

/** Paramètres scrypt : coût recommandé pour un usage interactif. */
const SCRYPT = { N: 2 ** 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
const KEY_LENGTH = 64;

/** Durée de vie d'une session, prolongée à chaque visite. */
export const SESSION_DAYS = 30;
/** Durée de validité d'un lien de réinitialisation du mot de passe. */
export const RESET_DAYS = 3;
/** Nom du cookie de session. */
export const SESSION_COOKIE = "polymorphe_session";

/** Longueur minimale d'un mot de passe. */
export const PASSWORD_MIN = 10;

/** Hache un mot de passe. Le format garde les paramètres pour pouvoir les changer plus tard. */
export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await scrypt(password, salt, KEY_LENGTH, SCRYPT);
  return [
    "scrypt",
    SCRYPT.N,
    SCRYPT.r,
    SCRYPT.p,
    salt.toString("base64"),
    key.toString("base64"),
  ].join("$");
}

/** Vérifie un mot de passe contre son empreinte, en temps constant. */
export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [algorithm, n, r, p, salt, key] = stored.split("$");
  if (algorithm !== "scrypt" || !n || !r || !p || !salt || !key) return false;
  const expected = Buffer.from(key, "base64");
  const actual = await scrypt(password, Buffer.from(salt, "base64"), expected.length, {
    N: Number(n),
    r: Number(r),
    p: Number(p),
    maxmem: SCRYPT.maxmem,
  });
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

/** Empreinte d'un jeton, pour le retrouver en base sans l'y stocker. */
export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

/** Jeton aléatoire de 256 bits, lisible dans une URL. */
export function newToken(): string {
  return randomBytes(32).toString("base64url");
}

/** Date dans un certain nombre de jours. */
export function daysFromNow(days: number): Date {
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000);
}

/** Ouvre une session et renvoie le jeton à mettre dans le cookie. */
export async function openSession(db: Database, userId: string): Promise<string> {
  const token = newToken();
  await db
    .insert(sessions)
    .values({ tokenHash: hashToken(token), userId, expiresAt: daysFromNow(SESSION_DAYS) });
  // Ménage : les sessions expirées de tous les utilisateurs.
  await db.delete(sessions).where(lt(sessions.expiresAt, new Date()));
  return token;
}

/** L'utilisateur connecté, tel que les routes le voient. */
export type SessionUser = {
  id: string;
  name: string;
  username: string;
  email: string | null;
  role: "admin" | "user";
};

/**
 * Retrouve l'utilisateur d'une session encore valide, et prolonge la session
 * si elle a plus d'un jour.
 */
export async function readSession(db: Database, token: string): Promise<SessionUser | undefined> {
  const tokenHash = hashToken(token);
  const [row] = await db
    .select({
      id: users.id,
      name: users.name,
      username: users.username,
      email: users.email,
      role: users.role,
      disabledAt: users.disabledAt,
      expiresAt: sessions.expiresAt,
    })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(and(eq(sessions.tokenHash, tokenHash), gt(sessions.expiresAt, new Date())));
  // Un compte banni perd ses sessions ; on vérifie quand même ici, au cas
  // où une session aurait survécu.
  if (!row?.username || row.disabledAt) return undefined;

  const renewAfter = daysFromNow(SESSION_DAYS - 1);
  if (row.expiresAt < renewAfter) {
    await db
      .update(sessions)
      .set({ expiresAt: daysFromNow(SESSION_DAYS) })
      .where(eq(sessions.tokenHash, tokenHash));
  }
  return {
    id: row.id,
    name: row.name,
    username: row.username,
    email: row.email,
    role: row.role === "admin" ? "admin" : "user",
  };
}

/** Ferme une session. */
export async function closeSession(db: Database, token: string): Promise<void> {
  await db.delete(sessions).where(eq(sessions.tokenHash, hashToken(token)));
}

/**
 * Limite des tentatives, en mémoire : au plus `MAX_ATTEMPTS` par clé sur
 * `WINDOW_MS`. Sert aux échecs de connexion (par identifiant et par adresse
 * IP) et aux inscriptions (par adresse IP). Suffisant pour
 * un serveur unique ; remis à zéro au redémarrage.
 */
const MAX_ATTEMPTS = 5;
const WINDOW_MS = 15 * 60 * 1000;
const failures = new Map<string, number[]>();

/** Indique si une clé (identifiant ou IP) a épuisé ses tentatives. */
export function isRateLimited(key: string, now = Date.now()): boolean {
  const recent = (failures.get(key) ?? []).filter((time) => now - time < WINDOW_MS);
  failures.set(key, recent);
  return recent.length >= MAX_ATTEMPTS;
}

/** Enregistre une tentative : un échec de connexion, une inscription. */
export function recordFailure(key: string, now = Date.now()): void {
  failures.set(key, [...(failures.get(key) ?? []), now]);
}

/** Oublie les échecs d'une clé après une connexion réussie. */
export function clearFailures(key: string): void {
  failures.delete(key);
}
