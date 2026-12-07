/**
 * Campagnes : la table d'un MJ.
 *
 * - Le MJ crée une campagne pour un système de jeu ; elle porte un lien pour
 *   la rejoindre, qu'il peut changer à tout moment.
 * - Un joueur qui ouvre le lien y inscrit un ou plusieurs de ses personnages
 *   du même système. Il peut les retirer ; le MJ aussi.
 * - Le MJ lit les fiches de sa table, toujours à jour et en lecture seule :
 *   aucune route ici ne modifie un personnage. Le contenu privé d'un joueur
 *   (son homebrew du workshop) se résout avec les droits du joueur, pour que
 *   la fiche s'affiche entière.
 * - Les joueurs voient qui est à la table, mais pas les fiches des autres.
 * - Les PNJ de la campagne, réservés au MJ, sont dans `npcRoutes.ts`.
 */
import { randomBytes } from "node:crypto";
import { zValidator } from "@hono/zod-validator";
import { and, asc, desc, eq, inArray, or, sql } from "drizzle-orm";
import { Hono } from "hono";
import { z } from "zod";
import { error, type AuthEnv } from "./authRoutes.ts";
import type { Database } from "./database.ts";
import { campaignCharacters, campaigns, characters, users } from "./db/schema.ts";
import { npcRoutes } from "./npcRoutes.ts";
import { systems } from "./systems.ts";
import { resolveRevisions } from "./workshopRoutes.ts";

type Env = AuthEnv & { Variables: { userId: string } };

/** Code d'un lien pour rejoindre : 72 bits aléatoires, 12 caractères lisibles dans une URL. */
const newJoinCode = () => randomBytes(9).toString("base64url");

const nameSchema = z.string().trim().min(1, "Indiquez un nom.").max(80);
const campaignParam = zValidator("param", z.object({ id: z.uuid() }));
const characterParam = zValidator("param", z.object({ id: z.uuid(), characterId: z.uuid() }));

/** Réponses d'erreur communes. */
const notFound = () => error("not-found", "Campagne introuvable.");
const gmOnly = () => error("forbidden", "Réservé au MJ de la campagne.");

export function campaignRoutes(db: Database) {
  /** La campagne, si elle existe. */
  const findCampaign = async (id: string) => {
    const [campaign] = await db.select().from(campaigns).where(eq(campaigns.id, id));
    return campaign;
  };

  /** Indique si l'utilisateur a au moins un personnage à la table. */
  const plays = async (campaignId: string, userId: string) => {
    const [row] = await db
      .select({ id: characters.id })
      .from(campaignCharacters)
      .innerJoin(characters, eq(characters.id, campaignCharacters.characterId))
      .where(and(eq(campaignCharacters.campaignId, campaignId), eq(characters.ownerId, userId)))
      .limit(1);
    return Boolean(row);
  };

  /** Personnages de la table, avec leur joueur. */
  const tableOf = (campaignId: string) =>
    db
      .select({
        id: characters.id,
        name: characters.name,
        ownerId: characters.ownerId,
        ownerName: users.name,
        updatedAt: characters.updatedAt,
        portrait: sql<string | null>`${characters.data}->'identity'->>'portrait'`,
      })
      .from(campaignCharacters)
      .innerJoin(characters, eq(characters.id, campaignCharacters.characterId))
      .innerJoin(users, eq(users.id, characters.ownerId))
      .where(eq(campaignCharacters.campaignId, campaignId))
      .orderBy(asc(campaignCharacters.createdAt));

  /** Un personnage de la table, pour son MJ : le document complet et son joueur. */
  const tableCharacter = async (campaignId: string, characterId: string) => {
    const [row] = await db
      .select({
        id: characters.id,
        systemId: characters.systemId,
        name: characters.name,
        revision: characters.revision,
        data: characters.data,
        updatedAt: characters.updatedAt,
        portrait: sql<string | null>`${characters.data}->'identity'->>'portrait'`,
        ownerId: characters.ownerId,
      })
      .from(campaignCharacters)
      .innerJoin(characters, eq(characters.id, campaignCharacters.characterId))
      .where(
        and(
          eq(campaignCharacters.campaignId, campaignId),
          eq(campaignCharacters.characterId, characterId),
        ),
      );
    return row;
  };

  /** La campagne d'un lien, avec le nom du MJ. */
  const byCode = async (code: string) => {
    const [campaign] = await db
      .select({
        id: campaigns.id,
        name: campaigns.name,
        systemId: campaigns.systemId,
        ownerId: campaigns.ownerId,
        gmName: users.name,
      })
      .from(campaigns)
      .innerJoin(users, eq(users.id, campaigns.ownerId))
      .where(eq(campaigns.joinCode, code));
    return campaign;
  };

  return (
    new Hono<Env>()
      // Les campagnes que l'on mène, et celles où l'on joue.
      .get("/", async (c) => {
        const userId = c.get("userId");
        const playing = db
          .select({ id: campaignCharacters.campaignId })
          .from(campaignCharacters)
          .innerJoin(characters, eq(characters.id, campaignCharacters.characterId))
          .where(eq(characters.ownerId, userId));
        const list = await db
          .select({
            id: campaigns.id,
            name: campaigns.name,
            systemId: campaigns.systemId,
            ownerId: campaigns.ownerId,
            gmName: users.name,
            createdAt: campaigns.createdAt,
            characterCount: sql<number>`(select count(*)::int from ${campaignCharacters} where ${campaignCharacters.campaignId} = ${campaigns.id})`,
          })
          .from(campaigns)
          .innerJoin(users, eq(users.id, campaigns.ownerId))
          .where(or(eq(campaigns.ownerId, userId), inArray(campaigns.id, playing)))
          .orderBy(desc(campaigns.createdAt));
        return c.json({
          campaigns: list.map(({ ownerId, ...campaign }) => ({
            ...campaign,
            gm: ownerId === userId,
          })),
        });
      })

      .post(
        "/",
        zValidator("json", z.object({ name: nameSchema, systemId: z.string() })),
        async (c) => {
          const { name, systemId } = c.req.valid("json");
          if (!systems.has(systemId)) {
            return c.json(error("unknown-system", "Système de jeu inconnu."), 400);
          }
          const [created] = await db
            .insert(campaigns)
            .values({ ownerId: c.get("userId"), name, systemId, joinCode: newJoinCode() })
            .returning({ id: campaigns.id });
          return c.json({ campaign: created }, 201);
        },
      )

      // Ce qu'un lien permet de rejoindre, avant de choisir ses personnages.
      .get("/join/:code", async (c) => {
        const campaign = await byCode(c.req.param("code"));
        if (!campaign) {
          return c.json(error("invalid-join", "Ce lien de campagne n'est plus valable."), 404);
        }
        const { ownerId, ...visible } = campaign;
        return c.json({ campaign: { ...visible, gm: ownerId === c.get("userId") } });
      })

      // Inscrit des personnages du joueur à la table du lien.
      .post(
        "/join/:code",
        zValidator("json", z.object({ characterIds: z.array(z.uuid()).min(1).max(20) })),
        async (c) => {
          const campaign = await byCode(c.req.param("code"));
          if (!campaign) {
            return c.json(error("invalid-join", "Ce lien de campagne n'est plus valable."), 404);
          }
          const ids = [...new Set(c.req.valid("json").characterIds)];
          // Seulement ses propres personnages, et du système de la table.
          const own = await db
            .select({ id: characters.id, systemId: characters.systemId })
            .from(characters)
            .where(and(inArray(characters.id, ids), eq(characters.ownerId, c.get("userId"))));
          if (own.length !== ids.length) {
            return c.json(error("not-found", "Personnage introuvable."), 404);
          }
          if (own.some((character) => character.systemId !== campaign.systemId)) {
            return c.json(
              error("wrong-system", "Ce personnage n'est pas du système de la campagne."),
              400,
            );
          }
          await db
            .insert(campaignCharacters)
            .values(ids.map((characterId) => ({ campaignId: campaign.id, characterId })))
            .onConflictDoNothing();
          return c.json({ campaign: { id: campaign.id } });
        },
      )

      // Une campagne : le MJ voit tout, lien compris ; un joueur voit la table.
      .get("/:id", campaignParam, async (c) => {
        const userId = c.get("userId");
        const campaign = await findCampaign(c.req.valid("param").id);
        if (!campaign) return c.json(notFound(), 404);
        const gm = campaign.ownerId === userId;
        if (!gm && !(await plays(campaign.id, userId))) return c.json(notFound(), 404);
        const [owner] = await db
          .select({ name: users.name })
          .from(users)
          .where(eq(users.id, campaign.ownerId));
        const table = await tableOf(campaign.id);
        return c.json({
          campaign: {
            id: campaign.id,
            name: campaign.name,
            systemId: campaign.systemId,
            gmName: owner?.name ?? "",
            gm,
            createdAt: campaign.createdAt,
            // Le lien n'est montré qu'au MJ : c'est lui qui choisit qui invite.
            joinCode: gm ? campaign.joinCode : null,
          },
          characters: table.map(({ ownerId, ...character }) => ({
            ...character,
            mine: ownerId === userId,
          })),
        });
      })

      .patch(
        "/:id",
        campaignParam,
        zValidator("json", z.object({ name: nameSchema })),
        async (c) => {
          const updated = await db
            .update(campaigns)
            .set({ name: c.req.valid("json").name })
            .where(
              and(
                eq(campaigns.id, c.req.valid("param").id),
                eq(campaigns.ownerId, c.get("userId")),
              ),
            )
            .returning({ id: campaigns.id });
          if (updated.length === 0) return c.json(notFound(), 404);
          return c.json({ ok: true });
        },
      )

      // Un nouveau lien : l'ancien ne permet plus de rejoindre.
      .post("/:id/code", campaignParam, async (c) => {
        const [updated] = await db
          .update(campaigns)
          .set({ joinCode: newJoinCode() })
          .where(
            and(eq(campaigns.id, c.req.valid("param").id), eq(campaigns.ownerId, c.get("userId"))),
          )
          .returning({ joinCode: campaigns.joinCode });
        if (!updated) return c.json(notFound(), 404);
        return c.json(updated);
      })

      // Supprimer une campagne ne touche pas aux personnages.
      .delete("/:id", campaignParam, async (c) => {
        const deleted = await db
          .delete(campaigns)
          .where(
            and(eq(campaigns.id, c.req.valid("param").id), eq(campaigns.ownerId, c.get("userId"))),
          )
          .returning({ id: campaigns.id });
        if (deleted.length === 0) return c.json(notFound(), 404);
        return c.json({ deleted: true });
      })

      // La fiche d'un personnage de la table, pour le MJ seulement.
      .get("/:id/characters/:characterId", characterParam, async (c) => {
        const { id, characterId } = c.req.valid("param");
        const campaign = await findCampaign(id);
        if (!campaign) return c.json(notFound(), 404);
        if (campaign.ownerId !== c.get("userId")) return c.json(gmOnly(), 403);
        const character = await tableCharacter(id, characterId);
        if (!character) return c.json(error("not-found", "Personnage introuvable."), 404);
        // Le joueur n'a pas besoin d'être désigné par son identifiant interne.
        const { id: characterKey, systemId, name, revision, data, updatedAt, portrait } = character;
        return c.json({
          character: { id: characterKey, systemId, name, revision, data, updatedAt, portrait },
        });
      })

      // Le contenu qu'utilise cette fiche, résolu avec les droits de son
      // joueur : son contenu privé s'affiche aussi chez le MJ.
      .post(
        "/:id/characters/:characterId/content/resolve",
        characterParam,
        zValidator(
          "json",
          z.object({
            refs: z
              .array(z.object({ id: z.string().min(1), revision: z.number().int().positive() }))
              .max(500),
          }),
        ),
        async (c) => {
          const { id, characterId } = c.req.valid("param");
          const campaign = await findCampaign(id);
          if (!campaign) return c.json(notFound(), 404);
          if (campaign.ownerId !== c.get("userId")) return c.json(gmOnly(), 403);
          const character = await tableCharacter(id, characterId);
          if (!character) return c.json(error("not-found", "Personnage introuvable."), 404);
          const entries = await resolveRevisions(
            db,
            character.systemId,
            character.ownerId,
            c.req.valid("json").refs,
          );
          return c.json({ entries });
        },
      )

      // Retirer un personnage de la table : son joueur, ou le MJ.
      .delete("/:id/characters/:characterId", characterParam, async (c) => {
        const { id, characterId } = c.req.valid("param");
        const userId = c.get("userId");
        const campaign = await findCampaign(id);
        if (!campaign) return c.json(notFound(), 404);
        const character = await tableCharacter(id, characterId);
        if (!character) return c.json(error("not-found", "Personnage introuvable."), 404);
        if (campaign.ownerId !== userId && character.ownerId !== userId) {
          return c.json(gmOnly(), 403);
        }
        await db
          .delete(campaignCharacters)
          .where(
            and(
              eq(campaignCharacters.campaignId, id),
              eq(campaignCharacters.characterId, characterId),
            ),
          );
        return c.json({ deleted: true });
      })

      // Les PNJ du MJ.
      .route("/", npcRoutes(db))
  );
}
