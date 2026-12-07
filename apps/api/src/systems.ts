/**
 * Systèmes de jeu connus de l'API.
 *
 * L'API ne calcule pas les fiches : elle stocke les personnages et sert le
 * contenu. D'un système, elle n'a besoin que de savoir créer, valider et
 * nommer un personnage, et de connaître le contenu livré avec l'application.
 */
import type { z } from "zod";
import type { ContentEntry, SystemModule } from "@polymorphe/core";
import { loadDnd5eSrd } from "@polymorphe/content";
import { avatar, contentEntrySchema as avatarContentSchema } from "@polymorphe/avatar";
import { contentEntrySchema as cprContentSchema, cpr } from "@polymorphe/cpr";
import { contentEntrySchema, dnd5e } from "@polymorphe/dnd5e";

/** Ce que l'API utilise d'un système, sans dépendre du type de ses personnages. */
export type StoredSystem = Pick<
  SystemModule<unknown, unknown, unknown>,
  "id" | "schemaVersion" | "schema" | "create" | "nameOf"
> & {
  /** Contenu officiel livré avec l'application (SRD), s'il y en a. */
  loadContent(): ContentEntry[];
  /** Valide une entrée de contenu proposée dans le workshop. */
  contentSchema: z.ZodType<ContentEntry>;
  /** Types d'entrées que le workshop permet de créer. */
  workshopTypes: readonly string[];
};

const SYSTEMS: StoredSystem[] = [
  {
    id: dnd5e.id,
    schemaVersion: dnd5e.schemaVersion,
    schema: dnd5e.schema,
    create: dnd5e.create,
    // Le personnage a été validé par `schema` avant tout appel.
    nameOf: (data) => dnd5e.nameOf(dnd5e.schema.parse(data)),
    loadContent: loadDnd5eSrd,
    contentSchema: contentEntrySchema,
    workshopTypes: [
      "item",
      "spell",
      "race",
      "subrace",
      "class",
      "subclass",
      "background",
      "feat",
      "monster",
    ],
  },
  {
    id: cpr.id,
    schemaVersion: cpr.schemaVersion,
    schema: cpr.schema,
    create: cpr.create,
    nameOf: (data) => cpr.nameOf(cpr.schema.parse(data)),
    // Aucun contenu libre de droits : tout vient du workshop.
    loadContent: () => [],
    contentSchema: cprContentSchema,
    workshopTypes: ["weapon", "armor", "cyberware", "gear", "npc"],
  },
  {
    id: avatar.id,
    schemaVersion: avatar.schemaVersion,
    schema: avatar.schema,
    create: avatar.create,
    nameOf: (data) => avatar.nameOf(avatar.schema.parse(data)),
    // Aucun contenu libre de droits : livrets et techniques viennent du workshop.
    loadContent: () => [],
    contentSchema: avatarContentSchema,
    workshopTypes: ["playbook", "technique", "npc"],
  },
];

export const systems: ReadonlyMap<string, StoredSystem> = new Map(
  SYSTEMS.map((system) => [system.id, system]),
);
