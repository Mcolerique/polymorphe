/**
 * @polymorphe/avatar
 *
 * Système Avatar Legends : schéma du personnage, schéma du contenu, calcul de
 * la fiche et actions de modification.
 */
import type { SystemModule } from "@polymorphe/core";
import { reduce, type AvatarAction } from "./actions.ts";
import {
  characterSchema,
  createCharacter,
  SCHEMA_VERSION,
  type AvatarCharacter,
} from "./character.ts";
import { compute, type AvatarDerived } from "./compute.ts";
import type { AvatarContentEntry } from "./content.ts";

export * from "./actions.ts";
export * from "./character.ts";
export * from "./compute.ts";
export * from "./content.ts";
export * from "./npc.ts";
export * from "./effects.ts";
export * from "./rules.ts";

/** Le système Avatar Legends, tel que l'application le charge. */
export const avatar: SystemModule<
  AvatarCharacter,
  AvatarDerived,
  AvatarAction,
  AvatarContentEntry
> = {
  id: "avatar",
  schemaVersion: SCHEMA_VERSION,
  schema: characterSchema,
  create: createCharacter,
  nameOf: (character) => character.identity.name,
  compute,
  reduce,
};
