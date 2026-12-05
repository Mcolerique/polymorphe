/**
 * Fichier d'un personnage : export et import en JSON, pour copier un
 * personnage, le partager ou en garder une sauvegarde personnelle.
 *
 * Le fichier porte le document du personnage tel que la base le garde, avec
 * de quoi le reconnaître et le relire plus tard :
 *
 * ```json
 * {
 *   "format": "polymorphe.character",
 *   "version": 1,
 *   "systemId": "dnd5e",
 *   "exportedAt": "2026-12-05T10:00:00.000Z",
 *   "character": { … }
 * }
 * ```
 *
 * - `version` : version de cette enveloppe (`VERSION`, ci-dessous). Le
 *   document du personnage porte sa propre version (`schemaVersion`, fixée par
 *   `SCHEMA_VERSION` dans chaque jeu) : l'API refuse un document plus récent
 *   que ce qu'elle sait lire.
 * - Le contenu de jeu (sorts, classes, objets…) n'est cité que par son
 *   identifiant et sa révision, comme dans la base. Importé sur une autre
 *   instance, un contenu du workshop absent y est signalé par la fiche.
 */
import type { StoredCharacter } from "./api.ts";
import { t } from "./translate.ts";

const FORMAT = "polymorphe.character";
const VERSION = 1;

/** Ce qu'un fichier importé donne pour recréer le personnage. */
export type CharacterFile = { systemId: string; data: unknown };

/** Le contenu du fichier d'export d'un personnage. */
export function characterToFile(stored: StoredCharacter, now = new Date()): string {
  return `${JSON.stringify(
    {
      format: FORMAT,
      version: VERSION,
      systemId: stored.systemId,
      exportedAt: now.toISOString(),
      character: stored.data,
    },
    null,
    2,
  )}\n`;
}

/**
 * Nom du fichier d'export : le nom du personnage sans accents ni signes,
 * puis le jeu. « Élarion d'Ombre » en D&D → `elarion-d-ombre.dnd5e.json`.
 */
export function characterFileName(name: string, systemId: string): string {
  const slug = name
    .normalize("NFD")
    .replaceAll(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replaceAll(/[^a-z0-9]+/g, "-")
    .replaceAll(/^-+|-+$/g, "");
  return `${slug || "personnage"}.${systemId}.json`;
}

/** Erreur de lecture d'un fichier, au message prêt à afficher. */
export class CharacterFileError extends Error {
  override name = "CharacterFileError";
}

/** Lit un fichier d'export ; lève une `CharacterFileError` s'il n'en est pas un. */
export function parseCharacterFile(text: string): CharacterFile {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    throw new CharacterFileError(t("Ce fichier n'est pas un fichier de personnage Polymorphe."));
  }
  const file = json as Partial<Record<string, unknown>> | null;
  if (typeof file !== "object" || file === null || file.format !== FORMAT) {
    throw new CharacterFileError(t("Ce fichier n'est pas un fichier de personnage Polymorphe."));
  }
  if (typeof file.version !== "number" || file.version > VERSION) {
    throw new CharacterFileError(t("Ce fichier vient d'une version plus récente de Polymorphe."));
  }
  if (
    typeof file.systemId !== "string" ||
    typeof file.character !== "object" ||
    file.character === null
  ) {
    throw new CharacterFileError(t("Ce fichier de personnage est incomplet."));
  }
  return { systemId: file.systemId, data: file.character };
}

/** Fait télécharger un texte au navigateur, sous le nom donné. */
export function downloadText(fileName: string, text: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.click();
  // Le téléchargement a démarré : l'adresse temporaire peut être libérée.
  setTimeout(() => URL.revokeObjectURL(url), 0);
}
