/**
 * Lien du bandeau d'une fiche vers sa version à imprimer. Il reste en
 * consultation (téléphone) : un PDF s'enregistre et se partage de partout.
 */
import { Link } from "react-router";
import { t } from "../translate.ts";

export function PrintLink() {
  return (
    <Link
      // Relatif à la fiche : /characters/:id/print.
      to="print"
      title={t("Fiche à imprimer ou à enregistrer en PDF")}
      className="inline-flex items-center justify-center rounded-control border border-line-strong bg-surface px-2.5 py-1 text-sm hover:bg-surface-2"
    >
      {t("Imprimer")}
    </Link>
  );
}
