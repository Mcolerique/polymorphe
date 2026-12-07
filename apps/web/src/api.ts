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
  "Identifiant ou mot de passe incorrect.",
  "Mot de passe actuel incorrect.",
  "Contenu invalide.",
  "Le pack contient des erreurs.",
  "Ce type de contenu ne se crée pas ici.",
  "Contenu introuvable.",
  "Personnage introuvable.",
  "Révision introuvable.",
  "Sauvegarde introuvable.",
  "Trop de tentatives. Réessayez dans un quart d'heure.",
  "Connectez-vous d'abord.",
  "Système de jeu inconnu.",
  "Nom déjà utilisé plus haut dans le pack.",
  "Route inconnue.",
  "Compte introuvable.",
  "Ce compte a été banni. Voyez avec l'administrateur.",
  "Levez d'abord le bannissement.",
  "Vous ne pouvez pas bannir votre propre compte.",
  "Cet identifiant est déjà pris.",
  "Trop de comptes créés d'ici. Réessayez dans un quart d'heure.",
  "Indiquez votre identifiant.",
  "L'identifiant doit faire au moins 3 caractères.",
  "L'identifiant doit faire au plus 30 caractères.",
  "L'identifiant ne peut contenir que des lettres sans accent, des chiffres, et les signes . _ -",
  "Ce lien de réinitialisation n'est plus valable.",
  "Ce personnage vient d'une version plus récente de Polymorphe.",
  "Indiquez un nom.",
  "Campagne introuvable.",
  "Réservé au MJ de la campagne.",
  "Ce lien de campagne n'est plus valable.",
  "Ce personnage n'est pas du système de la campagne.",
  "PNJ introuvable.",
  "PNJ invalide.",
  "Modèle introuvable.",
  "Choisissez un modèle ou saisissez un bloc.",
  "Cette campagne n'est pas du même jeu que le PNJ.",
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
export type SessionUser = {
  id: string;
  /** Nom affiché : l'identifiant avec la casse choisie à l'inscription. */
  name: string;
  /** Identifiant de connexion, en minuscules. */
  username: string;
  email: string | null;
  role: "admin" | "user";
};

/** Un compte, tel que l'administration le liste. */
export type UserSummary = {
  id: string;
  name: string;
  username: string;
  email: string | null;
  role: "admin" | "user";
  /** Date du bannissement ; `null` pour un compte actif. */
  disabledAt: string | null;
  /** Fin de validité du lien de réinitialisation en cours, s'il y en a un. */
  resetExpiresAt: string | null;
  createdAt: string;
};

/** Une campagne, telle que la liste la renvoie. */
export type CampaignSummary = {
  id: string;
  name: string;
  systemId: string;
  gmName: string;
  /** Vrai pour les campagnes que l'on mène. */
  gm: boolean;
  createdAt: string;
  characterCount: number;
};

/** Une campagne ouverte, vue par son MJ ou par un joueur de la table. */
export type Campaign = {
  id: string;
  name: string;
  systemId: string;
  gmName: string;
  gm: boolean;
  createdAt: string;
  /** Code du lien pour rejoindre ; `null` pour les joueurs. */
  joinCode: string | null;
};

/** Un personnage de la table. */
export type CampaignCharacter = {
  id: string;
  name: string;
  ownerName: string;
  updatedAt: string;
  portrait: string | null;
  /** Vrai pour ses propres personnages. */
  mine: boolean;
};

/**
 * Un PNJ de campagne, que seul le MJ voit. `data` est son bloc de statistiques
 * (la forme du type de PNJ du système), `state` son état en partie.
 */
export type CampaignNpc = {
  id: string;
  name: string;
  /** Modèle du workshop et révision copiée ; nuls pour un PNJ saisi pour la campagne. */
  sourceId: string | null;
  sourceRevision: number | null;
  data: unknown;
  state: unknown;
  notes: string;
  defeated: boolean;
  createdAt: string;
  updatedAt: string;
};

/** Ce que le MJ peut changer d'un PNJ. */
export type NpcChanges = Partial<
  Pick<CampaignNpc, "name" | "data" | "state" | "notes" | "defeated">
>;

/** Ce qu'un lien de campagne permet de rejoindre. */
export type CampaignInvite = {
  id: string;
  name: string;
  systemId: string;
  gmName: string;
  /** Vrai si l'on est soi-même le MJ de cette campagne. */
  gm: boolean;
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
  /** Crée le compte admin ; un e-mail vide vaut « pas d'e-mail ». */
  async setup(account: { username: string; email: string; password: string }): Promise<void> {
    await request("POST", "/auth/setup", account);
  },
  /** `login` : l'identifiant, ou l'e-mail du compte. */
  async login(credentials: { login: string; password: string }): Promise<void> {
    await request("POST", "/auth/login", credentials);
  },
  async logout(): Promise<void> {
    await request("POST", "/auth/logout");
  },
  /** Crée un compte et connecte ; un e-mail vide vaut « pas d'e-mail ». */
  async register(account: { username: string; email: string; password: string }): Promise<void> {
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
  /** Bannit (`true`) un compte, ou lève son bannissement (`false`). */
  async setBanned(userId: string, banned: boolean): Promise<void> {
    const disabled = banned;
    await request("PATCH", `/admin/users/${userId}`, { disabled });
  },

  // ── Campagnes ──
  campaigns: {
    async list(): Promise<CampaignSummary[]> {
      return (await request<{ campaigns: CampaignSummary[] }>("GET", "/campaigns")).campaigns;
    },
    async create(campaign: { name: string; systemId: string }): Promise<{ id: string }> {
      return (await request<{ campaign: { id: string } }>("POST", "/campaigns", campaign)).campaign;
    },
    get(id: string): Promise<{ campaign: Campaign; characters: CampaignCharacter[] }> {
      return request("GET", `/campaigns/${id}`);
    },
    async rename(id: string, name: string): Promise<void> {
      await request("PATCH", `/campaigns/${id}`, { name });
    },
    /** Remplace le lien pour rejoindre ; l'ancien ne sert plus. */
    async newCode(id: string): Promise<string> {
      return (await request<{ joinCode: string }>("POST", `/campaigns/${id}/code`)).joinCode;
    },
    async remove(id: string): Promise<void> {
      await request("DELETE", `/campaigns/${id}`);
    },
    /** La campagne d'un lien (sinon `ApiError` 404). */
    async invite(code: string): Promise<CampaignInvite> {
      return (
        await request<{ campaign: CampaignInvite }>(
          "GET",
          `/campaigns/join/${encodeURIComponent(code)}`,
        )
      ).campaign;
    },
    /** Inscrit ses personnages à la table du lien. */
    async join(code: string, characterIds: string[]): Promise<void> {
      await request("POST", `/campaigns/join/${encodeURIComponent(code)}`, { characterIds });
    },
    /** Retire un personnage de la table (son joueur, ou le MJ). */
    async removeCharacter(id: string, characterId: string): Promise<void> {
      await request("DELETE", `/campaigns/${id}/characters/${characterId}`);
    },
    /** Fiche d'un personnage de la table, pour le MJ. */
    async character<Data>(id: string, characterId: string): Promise<StoredCharacter<Data>> {
      return (
        await request<{ character: StoredCharacter<Data> }>(
          "GET",
          `/campaigns/${id}/characters/${characterId}`,
        )
      ).character;
    },
    /** PNJ de la campagne, pour son MJ. */
    async npcs(id: string): Promise<CampaignNpc[]> {
      return (await request<{ npcs: CampaignNpc[] }>("GET", `/campaigns/${id}/npcs`)).npcs;
    },
    /**
     * Ajoute `count` exemplaires d'un modèle du workshop (`from`), ou d'un bloc
     * saisi pour la campagne (`data`, avec un nom).
     */
    async addNpcs(
      id: string,
      npc:
        | { from: { id: string; revision?: number }; name?: string; count: number }
        | { data: unknown; name: string; count: number },
    ): Promise<{ id: string; name: string }[]> {
      return (
        await request<{ npcs: { id: string; name: string }[] }>(
          "POST",
          `/campaigns/${id}/npcs`,
          npc,
        )
      ).npcs;
    },
    async updateNpc(id: string, npcId: string, changes: NpcChanges): Promise<CampaignNpc> {
      return (
        await request<{ npc: CampaignNpc }>("PATCH", `/campaigns/${id}/npcs/${npcId}`, changes)
      ).npc;
    },
    /** Copie un PNJ dans une autre campagne du MJ, du même jeu. */
    async copyNpc(id: string, npcId: string, campaignId: string): Promise<void> {
      await request("POST", `/campaigns/${id}/npcs/${npcId}/copy`, { campaignId });
    },
    async removeNpc(id: string, npcId: string): Promise<void> {
      await request("DELETE", `/campaigns/${id}/npcs/${npcId}`);
    },
    /** Contenu d'une fiche de la table, résolu avec les droits de son joueur. */
    async resolveContent<Entry extends ContentEntry>(
      id: string,
      characterId: string,
      refs: readonly { id: string; revision: number }[],
    ): Promise<Entry[]> {
      return (
        await request<{ entries: Entry[] }>(
          "POST",
          `/campaigns/${id}/characters/${characterId}/content/resolve`,
          { refs },
        )
      ).entries;
    },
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
    // Les monstres et les PNJ ne servent pas aux fiches : ils restent au MJ.
    const { entries } = await request<{ entries: Entry[] }>(
      "GET",
      `/systems/${systemId}/content?exclude=monster,npc`,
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
