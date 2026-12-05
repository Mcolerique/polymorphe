import { useRef, useState } from "react";
import { Link, useLoaderData, useNavigate, useRevalidator } from "react-router";
import { api, ApiError, type CharacterSummary } from "../api.ts";
import {
  CharacterFileError,
  characterFileName,
  characterToFile,
  downloadText,
  parseCharacterFile,
} from "../characterFile.ts";
import { findSystem, systemName, SYSTEMS } from "../systems/index.ts";
import { Button, Card } from "../ui.tsx";
import { useScreenMode } from "../layout/consultation.tsx";
import { LogoutButton } from "../session.tsx";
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

  const { narrow } = useScreenMode();

  // Import d'un fichier de personnage : le sélecteur de fichier est caché,
  // le bouton « Importer » l'ouvre.
  const fileInput = useRef<HTMLInputElement>(null);
  const [importError, setImportError] = useState("");

  const importFile = async (file: File | undefined) => {
    if (!file) return;
    setImportError("");
    try {
      const { systemId, data } = parseCharacterFile(await file.text());
      if (!findSystem(systemId)) {
        throw new CharacterFileError(
          t("Ce personnage est d'un jeu que Polymorphe ne connaît pas : « {0} ».", [systemId]),
        );
      }
      const created = await api.createCharacter(systemId, data);
      await navigate(`/characters/${created.id}`);
    } catch (cause) {
      setImportError(
        cause instanceof CharacterFileError || cause instanceof ApiError
          ? cause.message
          : t("Le serveur ne répond pas. Vérifiez votre connexion, puis réessayez."),
      );
    }
  };

  /** Télécharge le personnage tel qu'il est enregistré. */
  const exportCharacter = async (character: CharacterSummary) => {
    const stored = await api.getCharacter(character.id);
    downloadText(characterFileName(stored.name, stored.systemId), characterToFile(stored));
  };

  return (
    <main className="mx-auto max-w-5xl p-6">
      <header className="mb-6 flex flex-wrap items-center justify-between gap-2">
        <div className="flex-1">
          <h1 className="text-2xl font-bold">{t("Polymorphe")}</h1>
          <p className="text-sm text-muted">{t("Vos personnages")}</p>
        </div>
        <Button
          onClick={() => fileInput.current?.click()}
          title={t("Créer un personnage à partir d'un fichier exporté")}
        >
          {t("Importer")}
        </Button>
        <input
          ref={fileInput}
          type="file"
          accept=".json,application/json"
          aria-label={t("Fichier de personnage à importer")}
          className="hidden"
          onChange={(event) => {
            void importFile(event.target.files?.[0]);
            // Permet de reprendre le même fichier après une erreur.
            event.target.value = "";
          }}
        />
        <Button
          variant="primary"
          aria-expanded={SYSTEMS.length > 1 ? choosing : undefined}
          onClick={() => (SYSTEMS.length > 1 ? setChoosing(!choosing) : create(SYSTEMS[0]!.id))}
        >
          {t("Créer un personnage")}
        </Button>
      </header>

      {importError && (
        <p role="alert" className="mb-4 rounded-card bg-danger-soft px-3 py-2 text-sm text-danger">
          {importError}
        </p>
      )}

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
        <Card className="text-center text-muted">
          <p className="font-medium text-ink">{t("Créez votre premier personnage")}</p>
          <p className="text-sm">{t("Il apparaîtra ici, prêt à être ouvert en partie.")}</p>
        </Card>
      ) : (
        <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {characters.map((character) => (
            // Chaque carte prend l'ambiance de son jeu (thème posé sur la carte).
            <li
              key={character.id}
              data-system={character.systemId}
              className="pm-card flex flex-col overflow-hidden rounded-card border border-line bg-surface text-ink"
            >
              <Link
                to={`/characters/${character.id}`}
                className="flex flex-1 flex-col hover:bg-surface-2"
              >
                <div className="flex h-36 items-center justify-center border-b border-line bg-surface-2">
                  {character.portrait ? (
                    <img
                      src={character.portrait}
                      alt={t("Portrait de {0}", [character.name || t("Sans nom")])}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <span aria-hidden className="pm-display text-5xl text-accent">
                      {(character.name || "?").trim().charAt(0).toUpperCase()}
                    </span>
                  )}
                </div>
                <div className="flex flex-col gap-1 px-4 py-3">
                  <span className="pm-display truncate text-xl font-bold">
                    {character.name || t("Sans nom")}
                  </span>
                  <span className="pm-display text-xs tracking-wider text-accent uppercase">
                    {systemName(character.systemId)} {t("· modifié le")}{" "}
                    {new Date(character.updatedAt).toLocaleDateString(LOCALE)}
                  </span>
                </div>
              </Link>
              <div className="flex justify-end border-t border-line px-2 py-1">
                <Button
                  variant="ghost"
                  className="text-xs text-muted"
                  title={t("Télécharger ce personnage dans un fichier")}
                  onClick={() => void exportCharacter(character)}
                >
                  {t("Exporter")}
                </Button>
                <Button
                  variant="ghost"
                  className="text-xs text-muted"
                  onClick={() => remove(character)}
                >
                  {t("Supprimer")}
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {/* Sur téléphone, la barre n'a pas de déconnexion : elle se trouve ici. */}
      {narrow && (
        <div className="mt-6 flex justify-center">
          <LogoutButton />
        </div>
      )}
    </main>
  );
}
