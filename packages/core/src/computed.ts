/**
 * Valeurs calculées détaillées.
 *
 * Une valeur dérivée n'est jamais un simple nombre : elle garde la liste de ce
 * qui la compose, pour que la fiche puisse afficher « +10 = Charisme +4,
 * expertise +6 ».
 */

/** Une contribution à une valeur calculée. */
export type Part = {
  /**
   * Identifiant stable de l'origine : une entrée de contenu
   * (`class:bard#expertise`) ou une clé du moteur (`ability:dex`,
   * `proficiency`). L'interface le traduit en libellé à l'affichage.
   */
  source: string;
  value: number;
};

/** Une valeur calculée et le détail de son calcul. */
export type Computed = {
  total: number;
  parts: Part[];
  /** Présent quand l'utilisateur a forcé la valeur à la main. */
  overridden?: true;
};

/** Construit une valeur calculée à partir de ses contributions. */
export function sumParts(parts: Part[]): Computed {
  // Les contributions nulles n'apportent rien au détail affiché.
  const kept = parts.filter((part) => part.value !== 0);
  return { total: kept.reduce((sum, part) => sum + part.value, 0), parts: kept };
}
