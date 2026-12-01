/**
 * Page de création d'un personnage : charge ce dont l'assistant du système a
 * besoin, puis lui confie la page. À la fin, le personnage est enregistré et
 * sa fiche s'ouvre.
 */
import { data, useLoaderData, useNavigate, type LoaderFunctionArgs } from "react-router";
import { api } from "../api.ts";
import { findSystem } from "../systems/index.ts";
import { useSystemTheme } from "../theme/theme.ts";
import { t } from "../translate.ts";

export async function creationLoader({ params }: LoaderFunctionArgs) {
  const system = findSystem(params.systemId ?? "");
  if (!system) throw data(t("Système inconnu"), { status: 404 });
  return { systemId: system.id, loaded: await system.creation.load() };
}

export function CreationPage() {
  const { systemId, loaded } = useLoaderData<typeof creationLoader>();
  const navigate = useNavigate();
  // L'assistant prend l'ambiance du jeu choisi.
  useSystemTheme(systemId);
  // Le système est connu : le chargement aurait échoué sinon.
  const { Creator } = findSystem(systemId)!.creation;
  return (
    <Creator
      key={systemId}
      loaded={loaded}
      onCreate={async (character) => {
        const created = await api.createCharacter(systemId, character);
        await navigate(`/characters/${created.id}`, { replace: true });
      }}
    />
  );
}
