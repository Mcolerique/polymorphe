/**
 * Systèmes de jeu connus de l'API.
 *
 * L'API ne calcule pas les fiches : elle stocke les personnages et sert le
 * contenu. D'un système, elle n'a besoin que de savoir créer, valider et
 * nommer un personnage, et de connaître le contenu livré avec l'application.
 */
import type { ContentEntry, SystemModule } from "@polymorphe/core";
import { loadDnd5eSrd } from "@polymorphe/content";
import { dnd5e } from "@polymorphe/dnd5e";

/** Ce que l'API utilise d'un système, sans dépendre du type de ses personnages. */
export type StoredSystem = Pick<
  SystemModule<unknown, unknown, unknown>,
  "id" | "schemaVersion" | "schema" | "create" | "nameOf"
> & {
  /** Contenu officiel livré avec l'application (SRD). */
  loadContent(): ContentEntry[];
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
  },
];

export const systems: ReadonlyMap<string, StoredSystem> = new Map(
  SYSTEMS.map((system) => [system.id, system]),
);
