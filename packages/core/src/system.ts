/**
 * Contrat qu'un système de jeu implémente pour être utilisable par l'application.
 */
import type { z } from "zod";
import type { ContentEntry, ContentPack } from "./content.ts";

/**
 * Un système de jeu.
 *
 * @typeParam Data    ce qui est stocké pour un personnage (ses choix, son état)
 * @typeParam Derived la fiche calculée, jamais stockée
 * @typeParam Entry   les entrées de contenu que le système sait lire
 *
 * Les actions (`reduce`), l'assistant de progression et les composants de
 * fiche s'ajouteront à ce contrat avec les étapes suivantes.
 */
export interface SystemModule<Data, Derived, Entry extends ContentEntry = ContentEntry> {
  /** Identifiant stable du système, stocké sur chaque personnage. */
  id: string;
  /** Version du format de `Data`, pour migrer les personnages existants. */
  schemaVersion: number;
  /** Valide un personnage lu depuis la base ou reçu du client. */
  schema: z.ZodType<Data>;
  /** Crée un personnage vierge. */
  create(): Data;
  /** Calcule la fiche complète. Fonction pure : mêmes entrées, même résultat. */
  compute(data: Data, content: ContentPack<Entry>): Derived;
}
