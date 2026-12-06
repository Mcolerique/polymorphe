/**
 * Page de création d'un personnage : charge ce dont l'assistant du système a
 * besoin, puis lui confie la page. À la fin, le personnage est enregistré et
 * sa fiche s'ouvre.
 *
 * Venue du lien d'une campagne (`?join=code`), la création inscrit aussi le
 * personnage à la table, puis ouvre la page de la campagne.
 */
import { data, useLoaderData, useNavigate, type LoaderFunctionArgs } from "react-router";
import { api, type CampaignInvite } from "../api.ts";
import { findSystem } from "../systems/index.ts";
import { useSystemTheme } from "../theme/theme.ts";
import { t } from "../translate.ts";

export async function creationLoader({ params, request }: LoaderFunctionArgs) {
  const system = findSystem(params.systemId ?? "");
  if (!system) throw data(t("Système inconnu"), { status: 404 });
  // La table à rejoindre, si le lien est encore valable et du même jeu.
  const code = new URL(request.url).searchParams.get("join");
  let join: { code: string; campaign: CampaignInvite } | null = null;
  if (code) {
    const campaign = await api.campaigns.invite(code).catch(() => null);
    if (campaign && campaign.systemId === system.id && !campaign.gm) join = { code, campaign };
  }
  return { systemId: system.id, join, loaded: await system.creation.load() };
}

export function CreationPage() {
  const { systemId, join, loaded } = useLoaderData<typeof creationLoader>();
  const navigate = useNavigate();
  // L'assistant prend l'ambiance du jeu choisi.
  useSystemTheme(systemId);
  // Le système est connu : le chargement aurait échoué sinon.
  const { Creator } = findSystem(systemId)!.creation;
  return (
    <>
      {join && (
        <p
          role="status"
          className="mx-auto mt-4 max-w-5xl rounded-card bg-surface-2 px-4 py-2 text-sm text-ink-soft"
        >
          {t("Ce personnage rejoindra la table {0} dès sa création.", [join.campaign.name])}
        </p>
      )}
      <Creator
        key={systemId}
        loaded={loaded}
        onCreate={async (character) => {
          const created = await api.createCharacter(systemId, character);
          if (join) {
            // Le personnage est enregistré quoi qu'il arrive : si la table ne
            // l'accepte plus (lien changé entre-temps), sa fiche s'ouvre.
            const joined = await api.campaigns.join(join.code, [created.id]).then(
              () => true,
              () => false,
            );
            if (joined) {
              await navigate(`/campaigns/${join.campaign.id}`, { replace: true });
              return;
            }
          }
          await navigate(`/characters/${created.id}`, { replace: true });
        }}
      />
    </>
  );
}
