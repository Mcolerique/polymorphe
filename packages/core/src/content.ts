/**
 * Contenu de jeu : sorts, classes, objets… qu'il vienne du SRD ou du workshop.
 *
 * Ce module ne définit que l'enveloppe commune. Ce que contient une entrée
 * (`data`) est décrit par chaque système de jeu.
 */
import { z } from "zod";

/** Texte affichable. L'anglais est toujours présent et sert de repli. */
export const localizedTextSchema = z.object({
  en: z.string(),
  fr: z.string().optional(),
});
export type LocalizedText = z.infer<typeof localizedTextSchema>;

/**
 * Référence vers une entrée de contenu, à une révision précise. Les révisions
 * sont immuables : modifier une entrée crée une nouvelle révision et ne change
 * pas les personnages qui utilisent l'ancienne.
 */
export const refSchema = z.object({
  /** Identifiant stable, préfixé par le type : `spell:fireball`. */
  id: z.string().min(1),
  revision: z.number().int().positive(),
});
export type Ref = z.infer<typeof refSchema>;

/** Champs communs à toute entrée de contenu. */
export const contentEntryBaseSchema = z.object({
  id: z.string().min(1),
  revision: z.number().int().positive(),
  name: localizedTextSchema,
});

/** Forme minimale d'une entrée de contenu, quel que soit le système. */
export type ContentEntry = z.infer<typeof contentEntryBaseSchema> & {
  type: string;
  data: unknown;
};

/** Le contenu disponible pendant un calcul. */
export interface ContentPack<Entry extends ContentEntry = ContentEntry> {
  /** Retrouve une entrée à la révision demandée, ou `undefined`. */
  get(ref: Ref): Entry | undefined;
}

/** Partie d'un identifiant après le préfixe de type : `item:whip` donne `whip`. */
export function slugOf(id: string): string {
  return id.slice(id.indexOf(":") + 1);
}

/** Construit un pack de contenu en mémoire à partir d'une liste d'entrées. */
export function createContentPack<Entry extends ContentEntry>(
  entries: readonly Entry[],
): ContentPack<Entry> {
  const byKey = new Map(entries.map((entry) => [`${entry.id}@${entry.revision}`, entry]));
  return { get: (ref) => byKey.get(`${ref.id}@${ref.revision}`) };
}
