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
    const client = new PGlite(options.dataDir);
    const db = drizzlePglite(client, { schema });
    await migratePglite(db, { migrationsFolder: MIGRATIONS });
    handle = { db, close: () => client.close() };
  }
  await handle.db
    .insert(schema.users)
    .values({ id: LOCAL_USER_ID, name: "Local", role: "admin" })
    .onConflictDoNothing();
  return handle;
}
