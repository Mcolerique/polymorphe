/**
 * Client de l'API.
 *
 * Toutes les requêtes passent par `/api`, que Vite relaie vers l'API en
 * développement et que le proxy servira en production.
 */
import type { ContentEntry } from "@polymorphe/core";

/** Un personnage tel que la liste le renvoie, sans son document. */
export type CharacterSummary = {
  id: string;
  systemId: string;
  name: string;
  revision: number;
  updatedAt: string;
};

/** Un personnage complet. `Data` est le document propre au système de jeu. */
export type StoredCharacter<Data = unknown> = CharacterSummary & { data: Data };

/** Erreur renvoyée par l'API, avec son code stable et le corps de la réponse. */
export class ApiError extends Error {
  override name = "ApiError";
  status: number;
  code: string;
  body: unknown;

  constructor(status: number, code: string, message: string, body: unknown) {
    super(message);
    this.status = status;
    this.code = code;
    this.body = body;
  }
}

/** Envoie une requête et renvoie le corps JSON, ou lève une `ApiError`. */
async function request<Result>(method: string, path: string, body?: unknown): Promise<Result> {
  const response = await fetch(`/api${path}`, {
    method,
    ...(body === undefined
      ? {}
      : { headers: { "content-type": "application/json" }, body: JSON.stringify(body) }),
  });
  const payload: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const error = (payload as { error?: { code?: string; message?: string } } | null)?.error;
    throw new ApiError(
      response.status,
      error?.code ?? "unknown",
      error?.message ?? `Erreur ${response.status}`,
      payload,
    );
  }
  return payload as Result;
}

export const api = {
  /** Contenu de jeu visible pour un système, à sa révision courante. */
  async content<Entry extends ContentEntry>(systemId: string): Promise<Entry[]> {
    const { entries } = await request<{ entries: Entry[] }>("GET", `/systems/${systemId}/content`);
    return entries;
  },

  async listCharacters(): Promise<CharacterSummary[]> {
    const { characters } = await request<{ characters: CharacterSummary[] }>("GET", "/characters");
    return characters;
  },

  async createCharacter(systemId: string): Promise<StoredCharacter> {
    const { character } = await request<{ character: StoredCharacter }>("POST", "/characters", {
      systemId,
    });
    return character;
  },

  async getCharacter<Data>(id: string): Promise<StoredCharacter<Data>> {
    const { character } = await request<{ character: StoredCharacter<Data> }>(
      "GET",
      `/characters/${id}`,
    );
    return character;
  },

  /**
   * Sauvegarde un personnage. `revision` est celle qui a été lue : si elle est
   * périmée, l'API répond 409 (`ApiError` de code `conflict`).
   */
  async saveCharacter<Data>(
    id: string,
    revision: number,
    data: Data,
  ): Promise<StoredCharacter<Data>> {
    const { character } = await request<{ character: StoredCharacter<Data> }>(
      "PUT",
      `/characters/${id}`,
      { revision, data },
    );
    return character;
  },

  async deleteCharacter(id: string): Promise<void> {
    await request("DELETE", `/characters/${id}`);
  },
};
