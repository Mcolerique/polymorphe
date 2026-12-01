import { useState } from "react";
import { Link, useLoaderData, useNavigate, useRevalidator } from "react-router";
import { api, type CharacterSummary } from "../api.ts";
import { systemName, SYSTEMS } from "../systems/index.ts";
import { Button, Card } from "../ui.tsx";
import { LOCALE, t } from "../translate.ts";

/** Charge la liste des personnages avant d'afficher la page. */
export async function homeLoader(): Promise<CharacterSummary[]> {
  return api.listCharacters();
}

/** Page d'accueil : la liste des personnages. */
export function HomePage() {
  const characters = useLoaderData<typeof homeLoader>();
  const navigate = useNavigate();
  const revalidator = useRevalidator();

  // Choix du système, ouvert par « Créer un personnage » quand il y en a plusieurs.
  const [choosing, setChoosing] = useState(false);

  // La création passe par l'assistant du système.
  const create = (systemId: string) => navigate(`/characters/new/${systemId}`);

  const remove = async (character: CharacterSummary) => {
    const name = character.name || t("ce personnage sans nom");
    if (!window.confirm(t("Supprimer {0} ? Cette action est définitive.", [name]))) return;
    await api.deleteCharacter(character.id);
    await revalidator.revalidate();
  };

  return (
    <main className="mx-auto max-w-2xl p-6">
      <header className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">{t("Polymorphe")}</h1>
          <p className="text-sm text-neutral-500">{t("Vos personnages")}</p>
        </div>
        <Button
          variant="primary"
          aria-expanded={SYSTEMS.length > 1 ? choosing : undefined}
          onClick={() => (SYSTEMS.length > 1 ? setChoosing(!choosing) : create(SYSTEMS[0]!.id))}
        >
          {t("Créer un personnage")}
        </Button>
      </header>

      {choosing && (
        <Card className="mb-4">
          <p className="mb-2 text-sm font-medium">{t("Pour quel jeu ?")}</p>
          <div className="flex flex-wrap gap-2">
            {SYSTEMS.map((system) => (
              <Button key={system.id} onClick={() => create(system.id)}>
                {system.name}
              </Button>
            ))}
            <Button variant="ghost" onClick={() => setChoosing(false)}>
              {t("Annuler")}
            </Button>
          </div>
        </Card>
      )}

      {characters.length === 0 ? (
        <Card className="text-center text-neutral-500">
          <p className="font-medium text-neutral-800">{t("Créez votre premier personnage")}</p>
          <p className="text-sm">{t("Il apparaîtra ici, prêt à être ouvert en partie.")}</p>
        </Card>
      ) : (
        <ul className="flex flex-col gap-2">
          {characters.map((character) => (
            <li key={character.id}>
              <Card className="flex items-center gap-3">
                <Link to={`/characters/${character.id}`} className="min-w-0 flex-1">
                  <p className="truncate font-medium">{character.name || t("Sans nom")}</p>
                  <p className="text-xs text-neutral-500">
                    {systemName(character.systemId)} {t("· modifié le")}{" "}
                    {new Date(character.updatedAt).toLocaleDateString(LOCALE)}
                  </p>
                </Link>
                <Button variant="ghost" onClick={() => remove(character)}>
                  {t("Supprimer")}
                </Button>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
