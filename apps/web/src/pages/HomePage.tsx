import { Link, useLoaderData, useNavigate, useRevalidator } from "react-router";
import { api, type CharacterSummary } from "../api.ts";
import { Button, Card } from "../ui.tsx";

/** Noms affichés des systèmes de jeu. */
const SYSTEM_NAMES: Record<string, string> = { dnd5e: "D&D 5e" };

/** Charge la liste des personnages avant d'afficher la page. */
export async function homeLoader(): Promise<CharacterSummary[]> {
  return api.listCharacters();
}

/** Page d'accueil : la liste des personnages. */
export function HomePage() {
  const characters = useLoaderData<typeof homeLoader>();
  const navigate = useNavigate();
  const revalidator = useRevalidator();

  const create = async () => {
    const character = await api.createCharacter("dnd5e");
    await navigate(`/characters/${character.id}`);
  };

  const remove = async (character: CharacterSummary) => {
    const name = character.name || "ce personnage sans nom";
    if (!window.confirm(`Supprimer ${name} ? Cette action est définitive.`)) return;
    await api.deleteCharacter(character.id);
    await revalidator.revalidate();
  };

  return (
    <main className="mx-auto max-w-2xl p-6">
      <header className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Polymorphe</h1>
          <p className="text-sm text-neutral-500">Vos personnages</p>
        </div>
        <Button variant="primary" onClick={create}>
          Créer un personnage
        </Button>
      </header>

      {characters.length === 0 ? (
        <Card className="text-center text-neutral-500">
          <p className="font-medium text-neutral-800">Créez votre premier personnage</p>
          <p className="text-sm">Il apparaîtra ici, prêt à être ouvert en partie.</p>
        </Card>
      ) : (
        <ul className="flex flex-col gap-2">
          {characters.map((character) => (
            <li key={character.id}>
              <Card className="flex items-center gap-3">
                <Link to={`/characters/${character.id}`} className="min-w-0 flex-1">
                  <p className="truncate font-medium">{character.name || "Sans nom"}</p>
                  <p className="text-xs text-neutral-500">
                    {SYSTEM_NAMES[character.systemId] ?? character.systemId} · modifié le{" "}
                    {new Date(character.updatedAt).toLocaleDateString("fr-FR")}
                  </p>
                </Link>
                <Button variant="ghost" onClick={() => remove(character)}>
                  Supprimer
                </Button>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
