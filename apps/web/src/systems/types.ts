/**
 * Ce que le front attend d'un système de jeu.
 *
 * Les pages communes (liste des personnages, page d'une fiche, workshop) ne
 * connaissent aucun système en particulier : elles passent par ce contrat.
 * Chaque système fournit sa fiche et ses éditeurs du workshop.
 */
import type { ComponentType } from "react";
import type { StoredCharacter, WorkshopEntry } from "../api.ts";
import type { ContentResolver } from "../content.ts";

/** Un type de contenu que le workshop permet de créer. */
export type WorkshopType = {
  type: string;
  /** Nom au pluriel, pour le filtre des listes : « Objets ». */
  plural: string;
  /** Libellé du bouton de création : « Créer un objet ». */
  createLabel: string;
  /** Titre de la page de création : « Nouvel objet ». */
  newTitle: string;
};

/** Le workshop d'un système : ses types, ses éditeurs et l'affichage des entrées. */
export type WorkshopModule = {
  /** Types créables, dans l'ordre des boutons. */
  types: readonly WorkshopType[];
  /** Nom de chaque type de contenu, créable ou non : « Objet », « Classe »… */
  typeNames: Readonly<Record<string, string>>;
  /** Origine affichée pour le contenu livré avec l'application : « Contenu officiel (SRD) ». */
  officialLabel: string;
  /**
   * Types dont les entrées ont une image facultative (monstres, PNJ). Les
   * pages communes du workshop la gèrent, dans le champ `image` des données.
   */
  imageTypes?: readonly string[];
  /** Données d'une entrée neuve. */
  blank(type: string): unknown;
  /** Listes dont les éditeurs ont besoin (classes, races…), chargées avant la page. */
  loadOptions(): Promise<unknown>;
  /** Formulaire de saisie d'une entrée. `options` vient de `loadOptions`. */
  Editor: ComponentType<{
    type: string;
    data: unknown;
    onChange(data: unknown): void;
    options: unknown;
  }>;
  /** Met en forme les données juste avant l'envoi (lignes vides retirées…). */
  normalize?(type: string, data: unknown): unknown;
  /** Ce qui manque ou ne va pas dans une entrée, avant l'envoi au serveur. */
  problems(type: string, data: unknown): string[];
  /** Résumé lisible d'une entrée, sur sa page. */
  Details: ComponentType<{ entry: WorkshopEntry }>;
};

/**
 * Les PNJ de campagne d'un système : le bloc de statistiques (la forme du type
 * de PNJ du workshop), et l'état en partie que le MJ modifie.
 */
export type NpcModule = {
  /** Type d'entrée du workshop qui sert de bloc : `monster` (D&D) ou `npc`. */
  type: string;
  /** Le bloc de statistiques. */
  Block: ComponentType<{ data: unknown }>;
  /** L'état en partie, modifiable. */
  State: ComponentType<{ data: unknown; state: unknown; onChange(state: unknown): void }>;
  /** L'état en une ligne, sous le nom du PNJ : « PV 4/7 · empoisonné ». */
  summary(data: unknown, state: unknown): string;
};

/** Un système de jeu, vu du front. */
export type WebSystem = {
  id: string;
  /** Nom affiché : « D&D 5e ». */
  name: string;
  /**
   * Charge ce que la fiche doit avoir sous la main : personnage complété,
   * contenu. `resolve` retrouve le contenu qui manque (par défaut, avec les
   * droits de l'utilisateur connecté).
   */
  loadSheet(stored: StoredCharacter, resolve?: ContentResolver): Promise<unknown>;
  /** La fiche du personnage. `loaded` vient de `loadSheet`. */
  Sheet: ComponentType<{ loaded: unknown }>;
  /**
   * La fiche mise en page pour l'impression (et le PDF), en lecture seule.
   * Elle reçoit les mêmes données que `Sheet`.
   */
  Print: ComponentType<{ loaded: unknown }>;
  /** Le workshop du système ; absent tant que ses éditeurs n'existent pas. */
  workshop?: WorkshopModule;
  /** Les PNJ de campagne ; ils demandent le workshop, qui fournit leurs modèles. */
  npcs?: NpcModule;
  /** L'assistant de création du système. */
  creation: CreationModule;
};

/**
 * L'assistant de création d'un système : il remplit un personnage en mémoire,
 * puis le confie à `onCreate`, qui l'enregistre et ouvre sa fiche.
 */
export type CreationModule = {
  /** Charge ce dont l'assistant a besoin (le contenu du système). */
  load(): Promise<unknown>;
  Creator: ComponentType<{ loaded: unknown; onCreate(data: unknown): Promise<void> }>;
};

/** Un système qui a un workshop. */
export type WorkshopSystem = WebSystem & { workshop: WorkshopModule };
