/**
 * PNJ de campagne (Avatar Legends) : un PNJ du workshop, ou un bloc saisi pour
 * la campagne, avec son état en partie.
 */
import { z } from "zod";
import type { EntryOf } from "./content.ts";
import { BALANCE_LIMIT } from "./rules.ts";

/** Type d'entrée du workshop qui sert de modèle aux PNJ. */
export const NPC_TYPE = "npc";

/** État en partie : fatigue cochée, états subis, équilibre actuel. */
export const npcStateSchema = z.object({
  fatigue: z.number().int().min(0).max(20),
  /** États subis, parmi ceux du bloc (identifiant du jeu ou état inventé). */
  conditions: z.array(z.string().trim().min(1).max(60)).max(30).default([]),
  balance: z.number().int().min(-BALANCE_LIMIT).max(BALANCE_LIMIT),
});
export type NpcState = z.infer<typeof npcStateSchema>;

/** Un PNJ neuf n'a ni fatigue ni état, et part de son équilibre de départ. */
export function initialNpcState(data: EntryOf<"npc">["data"]): NpcState {
  return { fatigue: 0, conditions: [], balance: data.balance };
}
