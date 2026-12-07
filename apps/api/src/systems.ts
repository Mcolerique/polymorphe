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
import * as avatarSystem from "@polymorphe/avatar";
import * as cprSystem from "@polymorphe/cpr";
import * as dnd5eSystem from "@polymorphe/dnd5e";

const { avatar, contentEntrySchema: avatarContentSchema } = avatarSystem;
const { cpr, contentEntrySchema: cprContentSchema } = cprSystem;
const { dnd5e, contentEntrySchema } = dnd5eSystem;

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
  /** Les PNJ de campagne du système. */
  npc: NpcRules;
};

/**
 * Les PNJ de campagne d'un système : le type d'entrée qui leur sert de bloc de
 * statistiques, et leur état en partie.
 */
export type NpcRules = {
  /** Type d'entrée du workshop : `monster` (D&D) ou `npc`. */
  type: string;
  /** Valide l'état en partie d'un PNJ. */
  stateSchema: z.ZodType<unknown>;
  /** État d'un PNJ neuf, d'après son bloc (déjà validé). */
  initialState(data: unknown): unknown;
};

/** Règles de PNJ d'un paquet de système. */
function npcRules<Data>(system: {
  NPC_TYPE: string;
  npcStateSchema: z.ZodType<unknown>;
  initialNpcState(data: Data): unknown;
}): NpcRules {
  return {
    type: system.NPC_TYPE,
    stateSchema: system.npcStateSchema,
    initialState: (data) => system.initialNpcState(data as Data),
  };
}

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
    npc: npcRules(dnd5eSystem),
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
    npc: npcRules(cprSystem),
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
    npc: npcRules(avatarSystem),
  },
];

export const systems: ReadonlyMap<string, StoredSystem> = new Map(
  SYSTEMS.map((system) => [system.id, system]),
);
