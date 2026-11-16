/**
 * @polymorphe/content
 *
 * Contenu de jeu livré avec l'application. Pour l'instant : le SRD 5.1 de
 * D&D 5e, converti depuis 5e-database par `scripts/convert-srd.ts` et rangé
 * dans `data/dnd5e-srd/`.
 *
 * Ce paquet lit des fichiers : il ne s'utilise que côté serveur. Le navigateur
 * recevra le contenu par l'API.
 */
import { readdirSync, readFileSync } from "node:fs";
import { createContentPack, type ContentPack } from "@polymorphe/core";
import { contentEntrySchema, type Dnd5eContentEntry } from "@polymorphe/dnd5e";

const SRD_DIRECTORY = new URL("../data/dnd5e-srd/", import.meta.url);

/** Entrées déjà lues : les fichiers ne changent pas pendant l'exécution. */
let cached: Dnd5eContentEntry[] | undefined;

/** Lit et valide toutes les entrées du SRD D&D 5e. */
export function loadDnd5eSrd(): Dnd5eContentEntry[] {
  if (cached) return cached;
  const entries: Dnd5eContentEntry[] = [];
  for (const file of readdirSync(SRD_DIRECTORY).sort()) {
    if (!file.endsWith(".json")) continue;
    const raw: unknown[] = JSON.parse(readFileSync(new URL(file, SRD_DIRECTORY), "utf8"));
    for (const entry of raw) entries.push(contentEntrySchema.parse(entry));
  }
  cached = entries;
  return entries;
}

/** Le SRD D&D 5e sous forme de pack de contenu, prêt pour le calcul. */
export function loadDnd5eSrdPack(): ContentPack<Dnd5eContentEntry> {
  return createContentPack(loadDnd5eSrd());
}
