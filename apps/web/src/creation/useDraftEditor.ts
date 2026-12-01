/**
 * Éditeur d'un personnage en cours de création.
 *
 * Il offre la même interface que l'éditeur de la fiche (`useCharacterEditor`),
 * ce qui permet de réutiliser tels quels les composants des fiches, mais rien
 * n'est envoyé au serveur : le personnage n'existe qu'en mémoire jusqu'à la
 * fin de l'assistant.
 */
import { useCallback, useMemo, useState } from "react";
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
import type { CharacterEditor } from "../sheet/useCharacterEditor.ts";

export type DraftEditor<Data, Derived, Action> = CharacterEditor<Data, Derived, Action> & {
  /** Remplace tout le personnage (reconstruction des niveaux, par exemple). */
  replace(data: Data): void;
};

export function useDraftEditor<Data, Derived, Action, Entry extends ContentEntry>(
  system: Pick<SystemModule<Data, Derived, Action, Entry>, "compute" | "reduce" | "create">,
  content: ContentPack<Entry>,
  /** Personnage de départ ; par défaut, celui que crée le système. */
  initial: () => Data = system.create,
): DraftEditor<Data, Derived, Action> {
  const { compute, reduce } = system;
  const [history, setHistory] = useState(() => createHistory(initial()));
  const character = history.present;
  const sheet = useMemo(() => compute(character, content), [compute, character, content]);

  const dispatch = useCallback(
    (action: Action) =>
      setHistory((current) => record(current, reduce(current.present, action, content))),
    [reduce, content],
  );

  return {
    character,
    sheet,
    // Rien à enregistrer : le brouillon part au serveur à la fin de l'assistant.
    status: "saved",
    dispatch,
    replace: useCallback((data: Data) => setHistory((current) => record(current, data)), []),
    undo: useCallback(() => setHistory(undo), []),
    redo: useCallback(() => setHistory(redo), []),
    retry: () => {},
    canUndo: canUndo(history),
    canRedo: canRedo(history),
  };
}
