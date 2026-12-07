/**
 * PNJ de campagne (D&D 5e) : un monstre du workshop, ou un bloc saisi pour la
 * campagne, avec son état en partie. Le bloc de statistiques a la forme des
 * monstres (`monster`) ; l'état ne garde que ce qui change pendant la partie.
 */
import { z } from "zod";
import type { EntryOf } from "./content.ts";

/** Type d'entrée du workshop qui sert de modèle aux PNJ. */
export const NPC_TYPE = "monster";

/** État en partie : points de vie, points de vie temporaires, états subis. */
export const npcStateSchema = z.object({
  hp: z.number().int().min(0).max(9999),
  tempHp: z.number().int().min(0).max(999).default(0),
  /** Identifiants des états du jeu (`poisoned`), ou texte libre. */
  conditions: z.array(z.string().trim().min(1).max(60)).max(30).default([]),
});
export type NpcState = z.infer<typeof npcStateSchema>;

/** Un PNJ neuf a tous ses points de vie et aucun état. */
export function initialNpcState(data: EntryOf<"monster">["data"]): NpcState {
  return { hp: data.hitPoints.average, tempHp: 0, conditions: [] };
}
