/**
 * Effets utilisables dans le contenu Avatar Legends.
 *
 * Seule cible chiffrée pour l'instant : `stat:<carac>`, pour les manœuvres qui
 * augmentent une caractéristique (« +1 en Enthousiasme, maximum +3 »).
 */
import { z } from "zod";
import { bonusEffectSchema, flagEffectSchema } from "@polymorphe/core";

export const effectSchema = z.discriminatedUnion("type", [bonusEffectSchema, flagEffectSchema]);
export type Effect = z.infer<typeof effectSchema>;
