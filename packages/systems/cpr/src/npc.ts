/**
 * PNJ de campagne (Cyberpunk RED) : un PNJ du workshop, ou un bloc saisi pour
 * la campagne, avec son état en partie.
 */
import { z } from "zod";
import type { EntryOf } from "./content.ts";

/** Type d'entrée du workshop qui sert de modèle aux PNJ. */
export const NPC_TYPE = "npc";

/**
 * État en partie : points de santé et pouvoir d'arrêt restant de l'armure,
 * qui s'use à chaque tir qui la traverse.
 */
export const npcStateSchema = z.object({
  hp: z.number().int().min(0).max(999),
  sp: z.object({
    head: z.number().int().min(0).max(50),
    body: z.number().int().min(0).max(50),
  }),
});
export type NpcState = z.infer<typeof npcStateSchema>;

/** Un PNJ neuf a tous ses PS et une armure intacte. */
export function initialNpcState(data: EntryOf<"npc">["data"]): NpcState {
  return { hp: data.hitPoints, sp: { head: data.armor.head, body: data.armor.body } };
}
