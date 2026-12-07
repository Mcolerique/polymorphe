/**
 * @polymorphe/cpr
 *
 * Système Cyberpunk RED : schéma du personnage, schéma du contenu, calcul de
 * la fiche et actions de modification.
 */
import type { SystemModule } from "@polymorphe/core";
import { reduce, type CprAction } from "./actions.ts";
import {
  characterSchema,
  createCharacter,
  SCHEMA_VERSION,
  type CprCharacter,
} from "./character.ts";
import { compute, type CprDerived } from "./compute.ts";
import type { CprContentEntry } from "./content.ts";

export * from "./actions.ts";
export * from "./character.ts";
export * from "./compute.ts";
export * from "./content.ts";
export * from "./npc.ts";
export * from "./effects.ts";
export * from "./rules.ts";

/** Le système Cyberpunk RED, tel que l'application le charge. */
export const cpr: SystemModule<CprCharacter, CprDerived, CprAction, CprContentEntry> = {
  id: "cpr",
  schemaVersion: SCHEMA_VERSION,
  schema: characterSchema,
  create: createCharacter,
  // Dans la Rue, on est connu par son pseudo.
  nameOf: (character) => character.identity.handle || character.identity.name,
  compute,
  reduce,
};
