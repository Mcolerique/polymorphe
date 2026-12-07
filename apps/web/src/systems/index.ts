/**
 * Registre des systèmes de jeu connus du front.
 *
 * Ajouter un système, c'est l'inscrire ici avec sa fiche et son workshop : les
 * pages communes le proposent alors partout (création, workshop).
 */
import { AvatarPrint } from "../avatar/AvatarPrint.tsx";
import { AvatarSheet, loadAvatarSheet } from "../avatar/AvatarSheet.tsx";
import { AvatarCreator, loadAvatarCreation } from "../creation/avatar/AvatarCreator.tsx";
import { CprCreator, loadCprCreation } from "../creation/cpr/CprCreator.tsx";
import { Dnd5eCreator, loadDnd5eCreation } from "../creation/dnd5e/Dnd5eCreator.tsx";
import { CprPrint } from "../cpr/CprPrint.tsx";
import { CprSheet, loadCprSheet } from "../cpr/CprSheet.tsx";
import { Dnd5ePrint } from "../sheet/Dnd5ePrint.tsx";
import { Dnd5eSheet, loadDnd5eSheet } from "../sheet/SheetPage.tsx";
import { avatarNpcs, cprNpcs, dnd5eNpcs } from "../campaigns/npcModules.tsx";
import { avatarWorkshop } from "../workshop/avatar.tsx";
import { cprWorkshop } from "../workshop/cpr.tsx";
import { dnd5eWorkshop } from "../workshop/dnd5e.tsx";
import type { WebSystem, WorkshopSystem } from "./types.ts";
import { t } from "../translate.ts";

export type {
  CreationModule,
  NpcModule,
  WebSystem,
  WorkshopModule,
  WorkshopSystem,
  WorkshopType,
} from "./types.ts";

/** Les systèmes, dans l'ordre où ils sont proposés. */
export const SYSTEMS: readonly WebSystem[] = [
  {
    id: "dnd5e",
    name: "D&D 5e",
    loadSheet: loadDnd5eSheet,
    Sheet: Dnd5eSheet,
    Print: Dnd5ePrint,
    workshop: dnd5eWorkshop,
    npcs: dnd5eNpcs,
    creation: { load: loadDnd5eCreation, Creator: Dnd5eCreator },
  },
  {
    id: "cpr",
    name: t("Cyberpunk RED"),
    loadSheet: loadCprSheet,
    Sheet: CprSheet,
    Print: CprPrint,
    workshop: cprWorkshop,
    npcs: cprNpcs,
    creation: { load: loadCprCreation, Creator: CprCreator },
  },
  {
    id: "avatar",
    name: t("Avatar Legends"),
    loadSheet: loadAvatarSheet,
    Sheet: AvatarSheet,
    Print: AvatarPrint,
    workshop: avatarWorkshop,
    npcs: avatarNpcs,
    creation: { load: loadAvatarCreation, Creator: AvatarCreator },
  },
];

/** Les systèmes qui ont un workshop, dans l'ordre où ils sont proposés. */
export const WORKSHOP_SYSTEMS: readonly WorkshopSystem[] = SYSTEMS.filter(
  (system): system is WorkshopSystem => system.workshop !== undefined,
);

const byId = new Map(SYSTEMS.map((system) => [system.id, system]));

/** Le système d'identifiant donné, s'il est connu. */
export function findSystem(id: string): WebSystem | undefined {
  return byId.get(id);
}

/** Nom affiché d'un système, ou son identifiant s'il est inconnu. */
export function systemName(id: string): string {
  return byId.get(id)?.name ?? id;
}

/** Le système à workshop désigné par l'adresse (`:systemId`), ou une erreur 404. */
export function systemFromParams(params: { systemId?: string }): WorkshopSystem {
  const system = findSystem(params.systemId ?? "");
  if (!system?.workshop) throw new Response(t("Système inconnu"), { status: 404 });
  return system as WorkshopSystem;
}

/** Le système à workshop d'identifiant donné, s'il existe. */
export function findWorkshopSystem(id: string): WorkshopSystem | undefined {
  const system = findSystem(id);
  return system?.workshop ? (system as WorkshopSystem) : undefined;
}
