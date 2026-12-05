/**
 * Schéma de la base de données (PostgreSQL, décrit avec Drizzle).
 *
 * Les personnages et le contenu de jeu sont des documents JSON : leur forme
 * dépend du système de jeu et elle est validée par les schémas Zod des
 * systèmes, pas par la base. La base ne porte que ce qui sert à retrouver,
 * versionner et protéger ces documents.
 */
import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import type { LocalizedText } from "@polymorphe/core";

/** Colonne de date avec fuseau, remplie à la création de la ligne. */
const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();

/** Réglages internes de l'application, rangés par clé. */
export const appMeta = pgTable("app_meta", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
});

/**
 * Utilisateurs. Le premier compte (créé avant l'authentification, sans e-mail
 * ni mot de passe) est complété au premier lancement et devient l'admin.
 */
export const users = pgTable(
  "users",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull(),
    /** Adresse de connexion, toujours en minuscules. */
    email: text("email"),
    /** Empreinte du mot de passe (scrypt, voir `auth.ts`). Jamais le mot de passe lui-même. */
    passwordHash: text("password_hash"),
    /** `admin` ou `user`. */
    role: text("role").notNull().default("user"),
    /**
     * Compte désactivé par un admin : il ne peut plus se connecter, ses
     * sessions sont fermées. Ses personnages et son contenu restent en base.
     */
    disabledAt: timestamp("disabled_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (table) => [uniqueIndex("users_email_idx").on(table.email)],
);

/**
 * Sessions de connexion. Le navigateur garde un jeton aléatoire dans un
 * cookie ; la base n'en garde que l'empreinte : une fuite de la base ne donne
 * accès à aucune session.
 */
export const sessions = pgTable(
  "sessions",
  {
    /** Empreinte SHA-256 du jeton. */
    tokenHash: text("token_hash").primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: createdAt(),
  },
  (table) => [index("sessions_user_idx").on(table.userId)],
);

/** Invitations : un lien à usage unique pour créer un compte. */
export const invites = pgTable("invites", {
  id: uuid("id").primaryKey().defaultRandom(),
  /** Empreinte SHA-256 du jeton du lien. */
  tokenHash: text("token_hash").notNull().unique(),
  createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
  /** Note libre pour s'y retrouver : « Pour Camille ». */
  note: text("note").notNull().default(""),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  usedAt: timestamp("used_at", { withTimezone: true }),
  usedBy: uuid("used_by").references(() => users.id, { onDelete: "set null" }),
  createdAt: createdAt(),
});

/**
 * Réinitialisations de mot de passe : un lien à usage unique, créé par un
 * admin pour un compte, sur le modèle des invitations. Un seul lien en cours
 * par compte : en créer un nouveau remplace l'ancien.
 */
export const passwordResets = pgTable(
  "password_resets",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** Empreinte SHA-256 du jeton du lien. */
    tokenHash: text("token_hash").notNull().unique(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    usedAt: timestamp("used_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (table) => [index("password_resets_user_idx").on(table.userId)],
);

/** Personnages : un document par personnage, tous systèmes confondus. */
export const characters = pgTable(
  "characters",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ownerId: uuid("owner_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** Système de jeu : `dnd5e`, `cpr`… */
    systemId: text("system_id").notNull(),
    /** Version du format de `data`, pour les migrations de personnages. */
    schemaVersion: integer("schema_version").notNull(),
    /** Nom recopié depuis le document, pour lister sans lire les documents. */
    name: text("name").notNull(),
    data: jsonb("data").notNull(),
    /**
     * Numéro de sauvegarde, incrémenté à chaque écriture. Une sauvegarde doit
     * citer la révision qu'elle a lue : sinon un onglet resté ouvert écraserait
     * des changements plus récents.
     */
    revision: integer("revision").notNull().default(1),
    createdAt: createdAt(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("characters_owner_idx").on(table.ownerId)],
);

/** Dernières sauvegardes de chaque personnage, pour revenir en arrière. */
export const characterHistory = pgTable(
  "character_history",
  {
    characterId: uuid("character_id")
      .notNull()
      .references(() => characters.id, { onDelete: "cascade" }),
    revision: integer("revision").notNull(),
    data: jsonb("data").notNull(),
    createdAt: createdAt(),
  },
  (table) => [primaryKey({ columns: [table.characterId, table.revision] })],
);

/**
 * Entrées de contenu : une ligne par sort, classe, objet… Le contenu du SRD
 * appartient au système (`ownerId` nul) ; celui du workshop à son auteur.
 */
export const contentEntries = pgTable(
  "content_entries",
  {
    systemId: text("system_id").notNull(),
    /** Identifiant stable, préfixé par le type : `spell:fireball`. */
    id: text("id").notNull(),
    /** Type d'entrée : `spell`, `class`, `item`… */
    type: text("type").notNull(),
    ownerId: uuid("owner_id").references(() => users.id, { onDelete: "set null" }),
    /** `system` (SRD), `published` (workshop) ou `private`. */
    visibility: text("visibility").notNull(),
    /** Révision proposée par défaut aux nouveaux personnages. */
    currentRevision: integer("current_revision").notNull(),
    /** Une entrée archivée n'est plus proposée, mais reste lisible par les fiches qui l'utilisent. */
    archived: boolean("archived").notNull().default(false),
    /** Mots-clés libres, pour la recherche dans le workshop. */
    tags: jsonb("tags").$type<string[]>().notNull().default([]),
    createdAt: createdAt(),
    /** Date de la dernière révision ou du dernier changement d'état. */
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.systemId, table.id] }),
    index("content_entries_type_idx").on(table.systemId, table.type),
  ],
);

/** Révisions du contenu. Une révision publiée ne change plus. */
export const contentRevisions = pgTable(
  "content_revisions",
  {
    systemId: text("system_id").notNull(),
    entryId: text("entry_id").notNull(),
    revision: integer("revision").notNull(),
    name: jsonb("name").$type<LocalizedText>().notNull(),
    data: jsonb("data").notNull(),
    createdAt: createdAt(),
  },
  (table) => [primaryKey({ columns: [table.systemId, table.entryId, table.revision] })],
);
