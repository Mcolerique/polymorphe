/**
 * @polymorphe/dnd5e
 *
 * Système Donjons & Dragons 5e (édition 2014) : schéma du personnage, schéma
 * du contenu et calcul de la fiche.
 */
import type { SystemModule } from "@polymorphe/core";
import {
  characterSchema,
  createCharacter,
  SCHEMA_VERSION,
  type Dnd5eCharacter,
} from "./character.ts";
import { compute, type Dnd5eDerived } from "./compute.ts";
import type { Dnd5eContentEntry } from "./content.ts";

export * from "./character.ts";
export * from "./compute.ts";
export * from "./content.ts";
export * from "./effects.ts";
export * from "./rules.ts";

/** Le système D&D 5e, tel que l'application le charge. */
export const dnd5e: SystemModule<Dnd5eCharacter, Dnd5eDerived, Dnd5eContentEntry> = {
  id: "dnd5e",
  schemaVersion: SCHEMA_VERSION,
  schema: characterSchema,
  create: createCharacter,
  compute,
};
