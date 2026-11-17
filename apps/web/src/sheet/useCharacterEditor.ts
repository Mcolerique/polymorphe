/**
 * Éditeur d'un personnage : état courant, annulation et sauvegarde automatique.
 *
 * Toute modification passe par `dispatch(action)`. Le nouvel état entre dans
 * l'historique, la fiche est recalculée, et une sauvegarde part un peu plus
 * tard, quand l'utilisateur a fini sa série de modifications.
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  canRedo,
  canUndo,
  createHistory,
  record,
  redo,
  undo,
  type ContentEntry,
  type ContentPack,
  type SystemModule,
} from "@polymorphe/core";
import { api, ApiError, type StoredCharacter } from "../api.ts";

/** Délai sans modification avant d'envoyer la sauvegarde. */
const SAVE_DELAY = 800;
/** Délai avant de retenter une sauvegarde qui a échoué. */
const RETRY_DELAY = 5000;

/**
 * - `saved` : tout est enregistré
 * - `dirty` : des modifications attendent d'être envoyées
 * - `saving` : envoi en cours
 * - `error` : le dernier envoi a échoué, un nouvel essai est programmé
 * - `conflict` : le personnage a été modifié ailleurs ; il faut recharger
 * - `unauthenticated` : la session a expiré ; il faut se reconnecter
 */
export type SaveStatus = "saved" | "dirty" | "saving" | "error" | "conflict" | "unauthenticated";

/**
 * L'éditeur ne dépend d'aucun système : il reçoit le module du système, qui
 * fournit le calcul de la fiche et l'application des actions.
 */
export function useCharacterEditor<Data, Derived, Action, Entry extends ContentEntry>(
  system: Pick<SystemModule<Data, Derived, Action, Entry>, "compute" | "reduce">,
  initial: StoredCharacter<Data>,
  content: ContentPack<Entry>,
) {
  const { compute, reduce } = system;
  const [history, setHistory] = useState(() => createHistory(initial.data));
  // Dernier état confirmé par le serveur, et sa révision.
  const [saved, setSaved] = useState({ revision: initial.revision, data: initial.data });
  const [phase, setPhase] = useState<"idle" | "saving" | "error" | "conflict" | "unauthenticated">(
    "idle",
  );

  const character = history.present;
  const sheet = useMemo(() => compute(character, content), [compute, character, content]);

  const dispatch = useCallback(
    (action: Action) =>
      setHistory((current) => record(current, reduce(current.present, action, content))),
    [reduce, content],
  );

  const unsaved = character !== saved.data;
  let status: SaveStatus = "saved";
  if (phase === "conflict") status = "conflict";
  else if (phase === "unauthenticated") status = "unauthenticated";
  else if (phase === "saving") status = "saving";
  else if (unsaved) status = phase === "error" ? "error" : "dirty";

  // Sauvegarde automatique. L'effet se relance à chaque modification (ce qui
  // repousse l'envoi) et à la fin de chaque envoi (pour envoyer ce qui a
  // changé entre-temps).
  useEffect(() => {
    if (!unsaved || phase === "saving" || phase === "conflict" || phase === "unauthenticated") {
      return;
    }
    const timer = setTimeout(
      async () => {
        setPhase("saving");
        try {
          const result = await api.saveCharacter(initial.id, saved.revision, character);
          setSaved({ revision: result.revision, data: character });
          setPhase("idle");
        } catch (error) {
          if (error instanceof ApiError && error.code === "conflict") setPhase("conflict");
          else if (error instanceof ApiError && error.status === 401) setPhase("unauthenticated");
          else setPhase("error");
        }
      },
      phase === "error" ? RETRY_DELAY : SAVE_DELAY,
    );
    return () => clearTimeout(timer);
  }, [character, saved, phase, unsaved, initial.id]);

  // Prévient avant de quitter la page tant que tout n'est pas enregistré.
  useEffect(() => {
    if (status === "saved") return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [status]);

  const editor: CharacterEditor<Data, Derived, Action> = {
    character,
    sheet,
    status,
    dispatch,
    undo: useCallback(() => setHistory(undo), []),
    redo: useCallback(() => setHistory(redo), []),
    /** Relance la sauvegarde après une reconnexion. */
    retry: useCallback(() => setPhase("idle"), []),
    canUndo: canUndo(history),
    canRedo: canRedo(history),
  };
  return editor;
}

/** L'éditeur d'un personnage d'un système donné. */
export type CharacterEditor<Data, Derived, Action> = {
  character: Data;
  sheet: Derived;
  status: SaveStatus;
  dispatch(action: Action): void;
  undo(): void;
  redo(): void;
  retry(): void;
  canUndo: boolean;
  canRedo: boolean;
};
