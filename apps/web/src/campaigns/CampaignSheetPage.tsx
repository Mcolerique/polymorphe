/**
 * La fiche d'un personnage de la table, pour le MJ : en lecture seule.
 *
 * Elle reprend la fiche à imprimer du système, qui montre tout sans rien
 * cliquer ni rien modifier. Le contenu privé du joueur (son homebrew) se
 * résout par la campagne, avec les droits du joueur. La page se recharge
 * d'elle-même pendant la partie, pour suivre PV, emplacements, états…
 */
import { useEffect } from "react";
import { data, Link, useLoaderData, useRevalidator, type LoaderFunctionArgs } from "react-router";
import { api } from "../api.ts";
import { findSystem } from "../systems/index.ts";
import { useSystemTheme } from "../theme/theme.ts";
import { LOCALE, t } from "../translate.ts";
import { Button } from "../ui.tsx";

/** Délai entre deux mises à jour de la fiche, tant que la page est visible. */
const REFRESH_MS = 30_000;

export async function campaignSheetLoader({ params }: LoaderFunctionArgs) {
  const campaignId = params.id ?? "";
  const characterId = params.characterId ?? "";
  const stored = await api.campaigns.character(campaignId, characterId);
  const system = findSystem(stored.systemId);
  if (!system) {
    throw data(t("Le système « {0} » n'est pas pris en charge.", [stored.systemId]), {
      status: 501,
    });
  }
  const loaded = await system.loadSheet(stored, (_systemId, refs) =>
    api.campaigns.resolveContent(campaignId, characterId, refs),
  );
  return {
    campaignId,
    systemId: system.id,
    updatedAt: stored.updatedAt,
    loaded,
  };
}

export function CampaignSheetPage() {
  const { campaignId, systemId, updatedAt, loaded } = useLoaderData<typeof campaignSheetLoader>();
  const revalidator = useRevalidator();
  useSystemTheme(systemId);

  // Mise à jour régulière, seulement quand l'onglet est au premier plan.
  useEffect(() => {
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void revalidator.revalidate();
    }, REFRESH_MS);
    return () => window.clearInterval(timer);
  }, [revalidator]);

  // Le système est connu : le chargement aurait échoué sinon.
  const { Print } = findSystem(systemId)!;

  return (
    <div className="min-h-screen bg-page text-ink">
      <nav className="mx-auto flex max-w-[297mm] flex-wrap items-center gap-3 px-2 py-3">
        <Link to={`/campaigns/${campaignId}`} className="text-sm text-muted hover:text-ink">
          {t("← Retour à la campagne")}
        </Link>
        <p className="flex-1 text-xs text-muted">
          {t("Lecture seule · modifiée le {0} · mise à jour toutes les 30 secondes", [
            new Date(updatedAt).toLocaleString(LOCALE),
          ])}
        </p>
        <Button onClick={() => void revalidator.revalidate()}>{t("Actualiser")}</Button>
      </nav>
      {/* Les pages de la fiche sont des feuilles A4 : sur un petit écran, elles défilent de côté. */}
      <main className="overflow-x-auto pb-2">
        <Print loaded={loaded} />
      </main>
    </div>
  );
}
