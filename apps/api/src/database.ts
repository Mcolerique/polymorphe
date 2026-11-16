/**
 * Ouverture de la base de données.
 *
 * Deux moteurs, un seul schéma :
 * - PGlite, un PostgreSQL embarqué dans Node, pour le développement et les
 *   tests : rien à installer ni à lancer ;
 * - un serveur PostgreSQL en production, désigné par `DATABASE_URL`.
 *
 * Ce fichier doit rester directement dans `src/` : le chemin des migrations
 * est calculé par rapport à lui, et il doit valoir aussi pour le fichier
 * compilé dans `dist/`.
 */
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import { drizzle as drizzlePostgres } from "drizzle-orm/node-postgres";
import { migrate as migratePostgres } from "drizzle-orm/node-postgres/migrator";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { drizzle as drizzlePglite } from "drizzle-orm/pglite";
import { migrate as migratePglite } from "drizzle-orm/pglite/migrator";
import pg from "pg";
import * as schema from "./db/schema.ts";

/** La base, quel que soit le moteur derrière. */
export type Database = PgDatabase<PgQueryResultHKT, typeof schema>;

export type DatabaseHandle = { db: Database; close(): Promise<void> };

/** Dossier des migrations SQL générées par drizzle-kit. */
const MIGRATIONS = fileURLToPath(new URL("../drizzle", import.meta.url));

/**
 * Compte unique utilisé tant que l'authentification n'existe pas. Chaque
 * personnage a déjà un propriétaire : brancher les comptes ne demandera pas de
 * migration des données.
 */
export const LOCAL_USER_ID = "00000000-0000-4000-8000-000000000001";

/** Temps laissé à un processus précédent pour fermer la base, en millisecondes. */
const LOCK_WAIT = 10_000;

/** Indique si un processus existe encore. */
function isAlive(pid: number): boolean {
  try {
    // Le signal 0 ne fait rien : il teste seulement l'existence du processus.
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

/**
 * Réserve un dossier PGlite pour ce processus.
 *
 * PGlite charge la base en mémoire : deux processus ouverts sur le même
 * dossier ne se voient pas et le dernier fermé écrase le travail de l'autre.
 * Un fichier de verrou, qui contient le numéro du processus propriétaire,
 * l'empêche. Le cas courant est le redémarrage par `node --watch` : le
 * nouveau processus attend que l'ancien ait fini de fermer la base. Un verrou
 * laissé par un processus mort est repris.
 *
 * @returns la fonction qui libère le verrou
 */
async function lockDataDir(dataDir: string): Promise<() => void> {
  const lockFile = `${dataDir}.lock`;
  const deadline = Date.now() + LOCK_WAIT;
  for (;;) {
    let owner = Number.NaN;
    try {
      owner = Number(readFileSync(lockFile, "utf8"));
    } catch {
      // Pas de verrou : la voie est libre.
    }
    if (!Number.isInteger(owner) || owner === process.pid || !isAlive(owner)) break;
    if (Date.now() > deadline) {
      throw new Error(
        `La base ${dataDir} est déjà ouverte par le processus ${owner}. ` +
          "Arrêtez l'autre instance de l'API avant d'en lancer une nouvelle.",
      );
    }
    await sleep(100);
  }
  writeFileSync(lockFile, String(process.pid));
  return () => rmSync(lockFile, { force: true });
}

/**
 * Ouvre la base, applique les migrations en attente et crée le compte local.
 *
 * @param options.url     adresse d'un serveur PostgreSQL ; prioritaire
 * @param options.dataDir dossier de données PGlite ; absent : base en mémoire
 */
export async function openDatabase(
  options: { url?: string; dataDir?: string } = {},
): Promise<DatabaseHandle> {
  let handle: DatabaseHandle;
  if (options.url) {
    const pool = new pg.Pool({ connectionString: options.url });
    const db = drizzlePostgres(pool, { schema });
    await migratePostgres(db, { migrationsFolder: MIGRATIONS });
    handle = { db, close: () => pool.end() };
  } else {
    // PGlite ne crée pas les dossiers parents de son dossier de données.
    if (options.dataDir) mkdirSync(options.dataDir, { recursive: true });
    const unlock = options.dataDir ? await lockDataDir(options.dataDir) : () => {};
    const client = new PGlite(options.dataDir);
    const db = drizzlePglite(client, { schema });
    await migratePglite(db, { migrationsFolder: MIGRATIONS });
    handle = {
      db,
      close: async () => {
        await client.close();
        unlock();
      },
    };
  }
  await handle.db
    .insert(schema.users)
    .values({ id: LOCAL_USER_ID, name: "Local", role: "admin" })
    .onConflictDoNothing();
  return handle;
}
