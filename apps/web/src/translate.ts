/**
 * Langue de l'interface et traduction des textes.
 *
 * Les textes sont écrits en français dans le code et servent eux-mêmes de clé :
 * `t("Créer un personnage")`. En anglais, la traduction vient de
 * `locales/en.ts` ; un texte sans traduction reste en français. Les valeurs
 * variables passent par des repères numérotés : `t("Niveau {0}", [level])`.
 *
 * La langue est fixée au chargement de la page (choix enregistré, sinon
 * langue du navigateur). En changer recharge la page : les libellés calculés
 * une fois pour toutes (listes de compétences…) suivent ainsi sans effort, et
 * le navigateur prévient si des modifications ne sont pas encore enregistrées.
 */
import { EN } from "./locales/en.ts";

export const LANGUAGES = ["fr", "en"] as const;
export type Language = (typeof LANGUAGES)[number];

/** Clé du choix de langue dans le stockage du navigateur. */
const STORAGE_KEY = "polymorphe.language";

/** Langue enregistrée, sinon celle du navigateur ; français hors navigateur (tests). */
function initialLanguage(): Language {
  // Hors navigateur (tests), l'interface reste en français.
  if (typeof window === "undefined") return "fr";
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored === "fr" || stored === "en") return stored;
  } catch {
    // Stockage indisponible (navigation privée stricte) : on se rabat sur le navigateur.
  }
  return navigator.language.toLowerCase().startsWith("fr") ? "fr" : "en";
}

/** La langue de l'interface pour toute la durée de la page. */
export const language: Language = initialLanguage();

if (typeof document !== "undefined") document.documentElement.lang = language;

/**
 * Traduit un texte écrit en français. `values` remplit les repères `{0}`,
 * `{1}`… (ou `{nom}` avec un objet).
 */
export function t(text: string, values?: readonly unknown[] | Record<string, unknown>): string {
  const template = language === "en" ? (EN[text] ?? text) : text;
  if (!values) return template;
  return template.replace(/\{(\w+)\}/g, (marker, key: string) => {
    const value = Array.isArray(values)
      ? (values as readonly unknown[])[Number(key)]
      : (values as Record<string, unknown>)[key];
    return value === undefined ? marker : String(value);
  });
}

/**
 * Traduit un mot qui change de sens selon le jeu : la traduction se cherche
 * sous `contexte|texte` (« avatar|Concentration » donne « Focus »).
 */
export function tc(context: string, text: string): string {
  return language === "en" ? (EN[`${context}|${text}`] ?? EN[text] ?? text) : text;
}

/** Locale des dates et des nombres. */
export const LOCALE = language === "fr" ? "fr-FR" : "en-GB";

/** Change de langue : le choix est enregistré, puis la page se recharge. */
export function setLanguage(next: Language): void {
  if (next === language) return;
  try {
    localStorage.setItem(STORAGE_KEY, next);
  } catch {
    // Sans stockage, le changement ne vaut que jusqu'au prochain chargement.
  }
  window.location.reload();
}
