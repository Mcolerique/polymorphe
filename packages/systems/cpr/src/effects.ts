/**
 * Effets utilisables dans le contenu Cyberpunk RED (cyberimplants surtout).
 *
 * Cibles des effets `bonus` :
 *   `stat:<carac>`       une caractéristique (pas l'EMP, liée à l'Humanité)
 *   `skill:<compétence>` le score d'une compétence (toutes ses précisions)
 *   `initiative`, `hp`, `humanity` (Humanité maximum)
 *   `armor:head`, `armor:body`  PA de la tête ou du corps
 *
 * Cibles des effets `base` : `skill:<compétence>`. La valeur devient le niveau
 * minimum de la compétence, comme une puce de compétence qui la donne à 3.
 *
 * Variables des formules : `stat.<carac>` une fois les caractéristiques
 * calculées (donc pas dans un bonus à `stat:<carac>`).
 *
 * Les bonus d'une même entrée ne se cumulent pas : deux exemplaires du même
 * implant ne comptent qu'une fois.
 */
import { z } from "zod";
import {
  baseEffectSchema,
  bonusEffectSchema,
  flagEffectSchema,
  grantEffectSchema,
} from "@polymorphe/core";

export const effectSchema = z.discriminatedUnion("type", [
  bonusEffectSchema,
  baseEffectSchema,
  flagEffectSchema,
  grantEffectSchema,
]);
export type Effect = z.infer<typeof effectSchema>;
