/**
 * Registre des systèmes de jeu connus du front.
 *
 * Ajouter un système, c'est l'inscrire ici avec sa fiche et son workshop : les
 * pages communes le proposent alors partout (création, workshop).
 */
import { Dnd5eSheet, loadDnd5eSheet } from "../sheet/SheetPage.tsx";
import { dnd5eWorkshop } from "../workshop/dnd5e.tsx";
import type { WebSystem } from "./types.ts";

export type { WebSystem, WorkshopModule, WorkshopType } from "./types.ts";

/** Les systèmes, dans l'ordre où ils sont proposés. */
export const SYSTEMS: readonly WebSystem[] = [
  {
    id: "dnd5e",
    name: "D&D 5e",
    loadSheet: loadDnd5eSheet,
    Sheet: Dnd5eSheet,
    workshop: dnd5eWorkshop,
  },
];

const byId = new Map(SYSTEMS.map((system) => [system.id, system]));

/** Le système d'identifiant donné, s'il est connu. */
export function findSystem(id: string): WebSystem | undefined {
  return byId.get(id);
}

/** Nom affiché d'un système, ou son identifiant s'il est inconnu. */
export function systemName(id: string): string {
  return byId.get(id)?.name ?? id;
}

/** Le système désigné par l'adresse (`:systemId`), ou une erreur 404. */
export function systemFromParams(params: { systemId?: string }): WebSystem {
  const system = findSystem(params.systemId ?? "");
  if (!system) throw new Response("Système inconnu", { status: 404 });
  return system;
}
