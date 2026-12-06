/**
 * Page d'un personnage : charge le personnage, puis confie l'affichage à la
 * fiche de son système.
 */
import { data, useLoaderData, type LoaderFunctionArgs } from "react-router";
import { api } from "../api.ts";
import { findSystem } from "../systems/index.ts";
import { useSystemTheme } from "../theme/theme.ts";
import { t } from "../translate.ts";

export async function characterLoader({ params }: LoaderFunctionArgs) {
  const stored = await api.getCharacter(params.id ?? "");
  const system = findSystem(stored.systemId);
  if (!system) {
    throw data(t("Le système « {0} » n'est pas pris en charge.", [stored.systemId]), {
      status: 501,
    });
  }
  return {
    id: stored.id,
    systemId: system.id,
    name: stored.name,
    loaded: await system.loadSheet(stored),
  };
}

export function CharacterPage() {
  const { id, systemId, loaded } = useLoaderData<typeof characterLoader>();
  // La fiche prend l'ambiance de son jeu.
  useSystemTheme(systemId);
  // Le système est connu : le chargement aurait échoué sinon.
  const { Sheet } = findSystem(systemId)!;
  // La clé recrée la fiche quand on passe d'un personnage à un autre.
  return <Sheet key={id} loaded={loaded} />;
}
