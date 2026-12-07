/**
 * Unités de D&D 5e selon la langue de l'interface.
 *
 * Le contenu et les personnages gardent les unités du SRD : distances en
 * pieds, poids en livres. En français, on affiche et on saisit des mètres et
 * des kilogrammes, à la manière des livres français (5 pieds = 1,5 m,
 * 1 livre = 0,5 kg) ; en anglais, des pieds et des livres, sans conversion.
 *
 * Les libellés qui citent l'unité (« Poids (kg) ») passent par `t()` : leur
 * traduction anglaise porte l'unité anglaise. Seuls les nombres se
 * convertissent ici. Cyberpunk RED compte en mètres dans les deux langues,
 * comme son livre : il n'utilise pas ce module.
 */
import { language, t } from "./translate.ts";

/** Un pied vaut 30 cm dans les livres français : 30 pieds donnent 9 mètres. */
const METERS_PER_FOOT = 0.3;
/** Une livre vaut un demi-kilo dans les livres français. */
const KG_PER_POUND = 0.5;

/** Vrai quand l'interface affiche pieds et livres. */
const imperial = language === "en";

/** Arrondi au dixième, pour ne pas afficher 1.5000000000000002. */
const tenth = (value: number) => Math.round(value * 10) / 10;
/** Arrondi au centième, pour les petits poids (0,25 kg). */
const hundredth = (value: number) => Math.round(value * 100) / 100;

/** Convertit des pieds en mètres, à la manière des livres français (30 pieds = 9 m). */
export function feetToMeters(feet: number): number {
  return tenth(feet * METERS_PER_FOOT);
}

/** Pas des champs de distance : une case de 1,5 m, ou de 5 pieds. */
export const DISTANCE_STEP = imperial ? 5 : 1.5;

/** Une distance du contenu (en pieds), dans l'unité affichée. */
export function distanceValue(feet: number): number {
  return imperial ? feet : feetToMeters(feet);
}

/** Une distance saisie dans l'unité affichée, ramenée en pieds (entiers). */
export function distanceFromInput(value: number): number {
  return Math.round(imperial ? value : value / METERS_PER_FOOT);
}

/** Une distance mise en forme : « 9 m » ou « 30 ft ». */
export function distance(feet: number): string {
  return t("{0} m", [distanceValue(feet)]);
}

/** Un poids du contenu (en livres), dans l'unité affichée. */
export function weightValue(pounds: number): number {
  return hundredth(imperial ? pounds : pounds * KG_PER_POUND);
}

/** Un poids saisi dans l'unité affichée, ramené en livres. */
export function weightFromInput(value: number): number {
  return imperial ? value : value / KG_PER_POUND;
}

/** Un poids mis en forme, au dixième : « 7.5 kg » ou « 15 lb ». */
export function weight(pounds: number): string {
  return t("{0} kg", [tenth(imperial ? pounds : pounds * KG_PER_POUND)]);
}
