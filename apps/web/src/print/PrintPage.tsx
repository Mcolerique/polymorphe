/**
 * Page d'impression d'un personnage : sa fiche mise en page pour le papier,
 * propre à chaque jeu, à imprimer ou à enregistrer en PDF depuis la boîte
 * d'impression du navigateur (« Imprimer → Enregistrer en PDF »).
 *
 * À l'écran, la fiche s'affiche en feuilles A4 sous une barre d'actions ;
 * à l'impression, seules les feuilles restent (voir `@media print` dans index.css).
 * La page passe en mode clair, et son titre, repris comme nom du PDF, est
 * celui du personnage.
 */
import { useEffect } from "react";
import { Link, useLoaderData } from "react-router";
import { characterLoader } from "../pages/CharacterPage.tsx";
import { findSystem } from "../systems/index.ts";
import { useLightTheme, useSystemTheme } from "../theme/theme.ts";
import { t } from "../translate.ts";
import { Button } from "../ui.tsx";

/** Mêmes données que la fiche : le personnage complété et son contenu. */
export const printLoader = characterLoader;

export function PrintPage() {
  const { id, systemId, name, loaded } = useLoaderData<typeof printLoader>();
  useSystemTheme(systemId);
  useLightTheme();

  // Le navigateur propose le titre de la page comme nom du fichier PDF.
  useEffect(() => {
    const previous = document.title;
    document.title = name || t("Personnage");
    return () => {
      document.title = previous;
    };
  }, [name]);

  // Le système est connu : le chargement aurait échoué sinon.
  const { Print } = findSystem(systemId)!;

  return (
    <div className="min-h-screen bg-page text-ink print:min-h-0 print:bg-transparent">
      <nav className="mx-auto flex print:hidden max-w-[297mm] flex-wrap items-center gap-3 px-2 py-3">
        <Link to={`/characters/${id}`} className="text-sm text-muted hover:text-ink">
          {t("← Retour à la fiche")}
        </Link>
        <p className="flex-1 text-xs text-muted">
          {t("Pour un PDF, choisissez « Enregistrer au format PDF » comme imprimante.")}
        </p>
        <Button variant="primary" onClick={() => window.print()}>
          {t("Imprimer ou enregistrer en PDF")}
        </Button>
      </nav>
      {/*
        Chaque page de la fiche est une vraie feuille A4 (`Paper`) : sur
        téléphone, elle défile de côté plutôt que de se tasser.
      */}
      <main className="overflow-x-auto pb-2 print:overflow-visible print:pb-0">
        <Print loaded={loaded} />
      </main>
    </div>
  );
}
