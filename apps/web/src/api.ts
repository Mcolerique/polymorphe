/**
 * Client de l'API.
 *
 * Toutes les requêtes passent par `/api`, que Vite relaie vers l'API en
 * développement et que le proxy servira en production.
 */
import type { ContentEntry } from "@polymorphe/core";
import { t } from "./translate.ts";

/** Un personnage tel que la liste le renvoie, sans son document. */
export type CharacterSummary = {
  id: string;
  systemId: string;
  name: string;
  revision: number;
  updatedAt: string;
  /** Portrait intégré, s'il y en a un. */
  portrait: string | null;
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

/**
 * Messages d'erreur que l'API peut renvoyer. Ils sont traduits à l'affichage ;
 * la liste sert au test qui vérifie que chacun a sa traduction.
 */
export const SERVER_MESSAGES = [
  "Le premier compte existe déjà.",
  "Le personnage a été modifié ailleurs.",
  "Un compte utilise déjà cette adresse.",
  "Origine de la requête refusée.",
  "Réservé aux administrateurs.",
  "Seul l'auteur ou un admin peut archiver.",
  "Seul l'auteur peut modifier ce contenu.",
  "Seul l'auteur peut publier ce contenu.",
  "Cette sauvegarde n'est plus lisible.",
  "Personnage invalide.",
  "E-mail ou mot de passe incorrect.",
  "Mot de passe actuel incorrect.",
  "Contenu invalide.",
  "Ce lien d'invitation n'est plus valable.",
  "Le pack contient des erreurs.",
  "Ce type de contenu ne se crée pas ici.",
  "Contenu introuvable.",
  "Invitation introuvable ou déjà utilisée.",
  "Personnage introuvable.",
  "Révision introuvable.",
  "Sauvegarde introuvable.",
  "Trop de tentatives. Réessayez dans un quart d'heure.",
  "Connectez-vous d'abord.",
  "Système de jeu inconnu.",
  "Nom déjà utilisé plus haut dans le pack.",
  "Route inconnue.",
  "Compte introuvable.",
  "Ce compte est désactivé. Voyez avec l'administrateur.",
  "Réactivez d'abord ce compte.",
  "Vous ne pouvez pas désactiver votre propre compte.",
  "Ce lien de réinitialisation n'est plus valable.",
  "Ce personnage vient d'une version plus récente de Polymorphe.",
] as const;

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
      // Les messages de l'API sont en français : ils se traduisent à l'affichage.
      error?.message ? t(error.message) : t("Erreur {0}", [response.status]),
      payload,
    );
  }
  return payload as Result;
}

/** L'utilisateur connecté. */
export type SessionUser = { id: string; name: string; email: string; role: "admin" | "user" };

/** Une invitation, telle que l'administration la liste. */
export type Invite = {
  id: string;
  note: string;
  createdAt: string;
  expiresAt: string;
  usedAt: string | null;
  usedBy: string | null;
};

/** Un compte, tel que l'administration le liste. */
export type UserSummary = {
  id: string;
  name: string;
  email: string;
  role: "admin" | "user";
  /** Date de désactivation ; `null` pour un compte actif. */
  disabledAt: string | null;
  /** Fin de validité du lien de réinitialisation en cours, s'il y en a un. */
  resetExpiresAt: string | null;
  createdAt: string;
};

/** Une entrée du workshop, telle que les listes la renvoient. */
export type WorkshopSummary = {
  id: string;
  type: string;
  name: { en: string; fr?: string };
  visibility: "system" | "published" | "private";
  archived: boolean;
  currentRevision: number;
  tags: string[];
  ownerId: string | null;
  ownerName: string | null;
  updatedAt: string;
  mine: boolean;
};

/** Une entrée du workshop avec les données d'une révision. */
export type WorkshopEntry = WorkshopSummary & { revision: number; data: unknown };

/** Ce que devient chaque entrée d'un pack importé. */
export type ImportReport = {
  index: number;
  type: string;
  name: string;
  status: "created" | "updated" | "unchanged" | "invalid";
  id?: string;
  issues?: { path: string[]; message: string }[];
}[];

/** Ce qu'un auteur envoie pour créer ou réviser une entrée. */
export type WorkshopDraft = { name: { en: string; fr?: string }; data: unknown; tags: string[] };

export const api = {
  // ── Comptes ──
  status(): Promise<{ user: SessionUser | null; setupRequired: boolean }> {
    return request("GET", "/auth/status");
  },
  async setup(account: { name: string; email: string; password: string }): Promise<void> {
    await request("POST", "/auth/setup", account);
  },
  async login(credentials: { email: string; password: string }): Promise<void> {
    await request("POST", "/auth/login", credentials);
  },
  async logout(): Promise<void> {
    await request("POST", "/auth/logout");
  },
  /** Vérifie qu'un lien d'invitation est encore valable (sinon `ApiError` 404). */
  async checkInvite(token: string): Promise<void> {
    await request("GET", `/auth/invites/${encodeURIComponent(token)}`);
  },
  async register(account: {
    token: string;
    name: string;
    email: string;
    password: string;
  }): Promise<void> {
    await request("POST", "/auth/register", account);
  },
  async changePassword(passwords: { current: string; next: string }): Promise<void> {
    await request("POST", "/auth/password", passwords);
  },
  /** Nom du compte d'un lien de réinitialisation valable (sinon `ApiError` 404). */
  checkReset(token: string): Promise<{ name: string }> {
    return request("GET", `/auth/resets/${encodeURIComponent(token)}`);
  },
  /** Choisit un nouveau mot de passe avec le lien, et connecte. */
  async resetPassword(reset: { token: string; password: string }): Promise<void> {
    await request("POST", "/auth/reset", reset);
  },

  // ── Administration ──
  async invites(): Promise<Invite[]> {
    return (await request<{ invites: Invite[] }>("GET", "/admin/invites")).invites;
  },
  /** Crée une invitation ; le jeton n'est connu qu'à ce moment-là. */
  createInvite(
    note: string,
  ): Promise<{ invite: { id: string; expiresAt: string }; token: string }> {
    return request("POST", "/admin/invites", { note });
  },
  async revokeInvite(id: string): Promise<void> {
    await request("DELETE", `/admin/invites/${id}`);
  },
  async users(): Promise<UserSummary[]> {
    return (await request<{ users: UserSummary[] }>("GET", "/admin/users")).users;
  },
  /** Crée un lien de réinitialisation ; le jeton n'est connu qu'à ce moment-là. */
  createReset(userId: string): Promise<{ reset: { expiresAt: string }; token: string }> {
    return request("POST", `/admin/users/${userId}/reset`);
  },
  async revokeReset(userId: string): Promise<void> {
    await request("DELETE", `/admin/users/${userId}/reset`);
  },
  /** Désactive (`true`) ou réactive (`false`) un compte. */
  async setDisabled(userId: string, disabled: boolean): Promise<void> {
    await request("PATCH", `/admin/users/${userId}`, { disabled });
  },

  // ── Workshop ──
  workshop: {
    async list(
      systemId: string,
      query: {
        type?: string;
        q?: string;
        scope?: "community" | "mine" | "all";
        archived?: boolean;
      },
    ): Promise<{ entries: WorkshopSummary[]; total: number }> {
      const params = new URLSearchParams();
      if (query.type) params.set("type", query.type);
      if (query.q) params.set("q", query.q);
      if (query.scope) params.set("scope", query.scope);
      if (query.archived) params.set("archived", "true");
      return request("GET", `/workshop/${systemId}/entries?${params}`);
    },
    get(
      systemId: string,
      id: string,
      revision?: number,
    ): Promise<{ entry: WorkshopEntry; revisions: { revision: number; createdAt: string }[] }> {
      const query = revision ? `?revision=${revision}` : "";
      return request("GET", `/workshop/${systemId}/entries/${encodeURIComponent(id)}${query}`);
    },
    async create(
      systemId: string,
      draft: WorkshopDraft & { type: string; visibility?: "private" | "published" },
    ): Promise<WorkshopSummary> {
      return (
        await request<{ entry: WorkshopSummary }>("POST", `/workshop/${systemId}/entries`, draft)
      ).entry;
    },
    async update(systemId: string, id: string, draft: WorkshopDraft): Promise<WorkshopSummary> {
      return (
        await request<{ entry: WorkshopSummary }>(
          "PUT",
          `/workshop/${systemId}/entries/${encodeURIComponent(id)}`,
          draft,
        )
      ).entry;
    },
    async setVisibility(systemId: string, id: string, visibility: "private" | "published") {
      await request("POST", `/workshop/${systemId}/entries/${encodeURIComponent(id)}/visibility`, {
        visibility,
      });
    },
    async setArchived(systemId: string, id: string, archived: boolean) {
      await request("POST", `/workshop/${systemId}/entries/${encodeURIComponent(id)}/archive`, {
        archived,
      });
    },
    /**
     * Importe un pack d'entrées. Avec `dryRun`, rien n'est écrit. Le rapport
     * revient aussi quand le pack est refusé pour cause d'erreurs.
     */
    async import(
      systemId: string,
      pack: {
        entries: (WorkshopDraft & { type: string })[];
        visibility: "private" | "published";
        dryRun: boolean;
      },
    ): Promise<{ ok: boolean; report: ImportReport }> {
      try {
        const { report } = await request<{ report: ImportReport }>(
          "POST",
          `/workshop/${systemId}/import`,
          pack,
        );
        return { ok: true, report };
      } catch (cause) {
        const report = (cause as ApiError).body as { report?: ImportReport } | undefined;
        if (cause instanceof ApiError && report?.report)
          return { ok: false, report: report.report };
        throw cause;
      }
    },
  },

  // ── Contenu et personnages ──
  /** Contenu de jeu visible pour un système, à sa révision courante. */
  async content<Entry extends ContentEntry>(systemId: string): Promise<Entry[]> {
    // Les monstres ne servent pas aux fiches : ils restent dans le workshop.
    const { entries } = await request<{ entries: Entry[] }>(
      "GET",
      `/systems/${systemId}/content?exclude=monster`,
    );
    return entries;
  },

  /** Révisions précises d'entrées de contenu, même remplacées ou archivées depuis. */
  async resolveContent<Entry extends ContentEntry>(
    systemId: string,
    refs: readonly { id: string; revision: number }[],
  ): Promise<Entry[]> {
    const { entries } = await request<{ entries: Entry[] }>(
      "POST",
      `/systems/${systemId}/content/resolve`,
      { refs },
    );
    return entries;
  },

  async listCharacters(): Promise<CharacterSummary[]> {
    const { characters } = await request<{ characters: CharacterSummary[] }>("GET", "/characters");
    return characters;
  },

  /** Crée un personnage : vierge, ou avec les données remplies par l'assistant de création. */
  async createCharacter(systemId: string, data?: unknown): Promise<StoredCharacter> {
    const { character } = await request<{ character: StoredCharacter }>("POST", "/characters", {
      systemId,
      ...(data !== undefined && { data }),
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
