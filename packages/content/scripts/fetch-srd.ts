/**
 * Télécharge les données sources du SRD 5.1 dans `.cache/` (non versionné).
 *
 * Source : le dépôt open source 5e-bits/5e-database, à une révision figée pour
 * que la conversion donne toujours le même résultat. Pour suivre une mise à
 * jour de la source, changer `COMMIT` puis relancer `srd:fetch` et
 * `srd:convert`.
 *
 * Usage : pnpm --filter @polymorphe/content srd:fetch
 */
import { mkdirSync, writeFileSync } from "node:fs";

/** Révision figée de 5e-database. */
const COMMIT = "a6212beb4b278917c2cff41c2b04c4ef4f3e0d6f";
const BASE = `https://raw.githubusercontent.com/5e-bits/5e-database/${COMMIT}/src/2014`;

/** Fichiers utiles à la fiche de personnage et au workshop (monstres). */
const FILES = [
  "Backgrounds",
  "Classes",
  "Equipment",
  "Feats",
  "Features",
  "Levels",
  "Magic-Items",
  "Monsters",
  "Proficiencies",
  "Races",
  "Spells",
  "Subclasses",
  "Subraces",
  "Traits",
];

/**
 * Langues à récupérer. La traduction française ne couvre ni les objets
 * magiques ni les monstres ; les tables de niveaux n'ont pas de texte.
 */
const LANGUAGES: Record<string, (file: string) => boolean> = {
  en: () => true,
  "fr-FR": (file) => !["Levels", "Magic-Items", "Monsters"].includes(file),
};

const cache = new URL("../.cache/5e-database/", import.meta.url);

for (const [language, wanted] of Object.entries(LANGUAGES)) {
  mkdirSync(new URL(`${language}/`, cache), { recursive: true });
  for (const file of FILES.filter(wanted)) {
    const response = await fetch(`${BASE}/${language}/5e-SRD-${file}.json`);
    if (!response.ok) throw new Error(`${language}/${file} : HTTP ${response.status}`);
    const body = await response.text();
    // Vérifie que le fichier reçu est bien du JSON avant de l'écrire.
    JSON.parse(body);
    writeFileSync(new URL(`${language}/${file}.json`, cache), body);
    console.log(`${language}/${file}.json (${Math.round(body.length / 1024)} ko)`);
  }
}
