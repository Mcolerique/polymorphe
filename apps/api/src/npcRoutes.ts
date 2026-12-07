/**
 * PNJ de campagne : ceux que le MJ fait vivre à sa table.
 *
 * - Toutes ces routes sont réservées au MJ de la campagne : un joueur ne voit
 *   jamais les PNJ, pas même leur nombre.
 * - Un PNJ se crée depuis un modèle du workshop (monstre en D&D, PNJ ailleurs) :
 *   son bloc de statistiques est copié, et le modèle cité à sa révision. Il
 *   peut aussi se saisir pour la campagne, sans modèle.
 * - Plusieurs exemplaires d'un même modèle sont numérotés : Gobelin 1,
 *   Gobelin 2… La numérotation reprend après le plus grand numéro en jeu.
 * - Un PNJ garde son état en partie (PV, fatigue, états…), ses notes, et peut
 *   être marqué vaincu. Le copier dans une autre campagne du même MJ donne un
 *   PNJ indépendant.
 */
import { zValidator } from "@hono/zod-validator";
import { and, asc, eq, or } from "drizzle-orm";
import { Hono } from "hono";
import { z } from "zod";
import { error, type AuthEnv } from "./authRoutes.ts";
import type { Database } from "./database.ts";
import { campaignNpcs, campaigns, contentEntries } from "./db/schema.ts";
import { systems, type StoredSystem } from "./systems.ts";
import { resolveRevisions } from "./workshopRoutes.ts";

type Env = AuthEnv & { Variables: { userId: string } };

const nameSchema = z.string().trim().min(1, "Indiquez un nom.").max(80);
const campaignParam = zValidator("param", z.object({ id: z.uuid() }));
const npcParam = zValidator("param", z.object({ id: z.uuid(), npcId: z.uuid() }));

/** Réponses d'erreur communes. */
const notFound = () => error("not-found", "Campagne introuvable.");
const npcNotFound = () => error("not-found", "PNJ introuvable.");
const invalid = (issues: unknown) => ({ ...error("invalid-npc", "PNJ invalide."), issues });

/** Colonnes renvoyées pour un PNJ. */
const columns = {
  id: campaignNpcs.id,
  name: campaignNpcs.name,
  sourceId: campaignNpcs.sourceId,
  sourceRevision: campaignNpcs.sourceRevision,
  data: campaignNpcs.data,
  state: campaignNpcs.state,
  notes: campaignNpcs.notes,
  defeated: campaignNpcs.defeated,
  createdAt: campaignNpcs.createdAt,
  updatedAt: campaignNpcs.updatedAt,
};

/** Échappe un texte pour l'insérer tel quel dans une expression régulière. */
const escape = (text: string) => text.replaceAll(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * Noms de `count` nouveaux exemplaires de `base`, d'après les noms déjà en jeu.
 * Un seul exemplaire, sans homonyme, garde le nom tel quel ; sinon on numérote
 * après le plus grand numéro existant (un « Gobelin » sans numéro compte pour 1).
 */
export function numberedNames(base: string, count: number, existing: readonly string[]): string[] {
  const pattern = new RegExp(`^${escape(base)}(?: (\\d+))?$`);
  let highest = 0;
  for (const name of existing) {
    const match = pattern.exec(name);
    if (match) highest = Math.max(highest, match[1] ? Number(match[1]) : 1);
  }
  if (highest === 0 && count === 1) return [base];
  return Array.from({ length: count }, (_, index) => `${base} ${highest + index + 1}`);
}

/** Valide un bloc de statistiques de PNJ avec le schéma de contenu du système. */
function parseData(system: StoredSystem, name: string, data: unknown) {
  const parsed = system.contentSchema.safeParse({
    id: `${system.npc.type}:campaign`,
    revision: 1,
    name: { en: name },
    type: system.npc.type,
    data,
  });
  return parsed.success
    ? { ok: true as const, data: parsed.data.data }
    : { ok: false as const, issues: parsed.error.issues };
}

export function npcRoutes(db: Database) {
  /** La campagne, si l'utilisateur en est le MJ, avec son système. */
  const gmCampaign = async (id: string, userId: string) => {
    const [campaign] = await db
      .select({ id: campaigns.id, systemId: campaigns.systemId })
      .from(campaigns)
      .where(and(eq(campaigns.id, id), eq(campaigns.ownerId, userId)));
    const system = campaign && systems.get(campaign.systemId);
    return campaign && system ? { ...campaign, system } : undefined;
  };

  /** Un PNJ de la campagne. */
  const findNpc = async (campaignId: string, npcId: string) => {
    const [npc] = await db
      .select({ ...columns, campaignId: campaignNpcs.campaignId })
      .from(campaignNpcs)
      .where(and(eq(campaignNpcs.campaignId, campaignId), eq(campaignNpcs.id, npcId)));
    return npc;
  };

  /** Noms des PNJ de la campagne, pour numéroter les nouveaux. */
  const namesIn = async (campaignId: string) =>
    (
      await db
        .select({ name: campaignNpcs.name })
        .from(campaignNpcs)
        .where(eq(campaignNpcs.campaignId, campaignId))
    ).map((row) => row.name);

  /** Le modèle demandé, s'il est visible et du bon type, à la révision voulue. */
  const findModel = async (
    systemId: string,
    type: string,
    userId: string,
    ref: { id: string; revision?: number | undefined },
  ) => {
    const [entry] = await db
      .select({ type: contentEntries.type, currentRevision: contentEntries.currentRevision })
      .from(contentEntries)
      .where(
        and(
          eq(contentEntries.systemId, systemId),
          eq(contentEntries.id, ref.id),
          or(
            eq(contentEntries.visibility, "system"),
            eq(contentEntries.visibility, "published"),
            eq(contentEntries.ownerId, userId),
          ),
        ),
      );
    if (!entry || entry.type !== type) return undefined;
    const revision = ref.revision ?? entry.currentRevision;
    const [found] = await resolveRevisions(db, systemId, userId, [{ id: ref.id, revision }]);
    return found;
  };

  return (
    new Hono<Env>()
      // Les PNJ de la campagne, dans l'ordre où ils sont entrés en jeu.
      .get("/:id/npcs", campaignParam, async (c) => {
        const campaign = await gmCampaign(c.req.valid("param").id, c.get("userId"));
        if (!campaign) return c.json(notFound(), 404);
        const npcs = await db
          .select(columns)
          .from(campaignNpcs)
          .where(eq(campaignNpcs.campaignId, campaign.id))
          .orderBy(asc(campaignNpcs.createdAt), asc(campaignNpcs.name));
        return c.json({ npcs });
      })

      // Ajoute un ou plusieurs exemplaires d'un modèle, ou un PNJ saisi pour la campagne.
      .post(
        "/:id/npcs",
        campaignParam,
        zValidator(
          "json",
          z
            .object({
              /** Modèle du workshop ; sans révision, sa version actuelle. */
              from: z
                .object({
                  id: z.string().min(1),
                  revision: z.number().int().positive().optional(),
                })
                .optional(),
              /** Bloc saisi pour la campagne, quand il n'y a pas de modèle. */
              data: z.unknown().optional(),
              /** Nom des exemplaires ; par défaut, celui du modèle. */
              name: nameSchema.optional(),
              count: z.number().int().min(1).max(20).default(1),
            })
            .refine((body) => Boolean(body.from) !== (body.data !== undefined), {
              message: "Choisissez un modèle ou saisissez un bloc.",
            })
            .refine((body) => body.from || body.name, {
              message: "Indiquez un nom.",
              path: ["name"],
            }),
        ),
        async (c) => {
          const userId = c.get("userId");
          const campaign = await gmCampaign(c.req.valid("param").id, userId);
          if (!campaign) return c.json(notFound(), 404);
          const { from, data, name, count } = c.req.valid("json");
          const { system } = campaign;

          let base: string;
          let source: { sourceId: string; sourceRevision: number } | undefined;
          let stats: unknown;
          if (from) {
            const model = await findModel(campaign.systemId, system.npc.type, userId, from);
            if (!model) return c.json(error("not-found", "Modèle introuvable."), 404);
            base = name ?? model.name.fr ?? model.name.en;
            source = { sourceId: model.id, sourceRevision: model.revision };
            stats = model.data;
          } else {
            base = name ?? "";
            const parsed = parseData(system, base, data);
            if (!parsed.ok) return c.json(invalid(parsed.issues), 400);
            stats = parsed.data;
          }

          const names = numberedNames(base, count, await namesIn(campaign.id));
          const state = system.npc.initialState(stats);
          const created = await db
            .insert(campaignNpcs)
            .values(
              names.map((npcName) => ({
                campaignId: campaign.id,
                name: npcName,
                ...source,
                data: stats,
                state,
              })),
            )
            .returning({ id: campaignNpcs.id, name: campaignNpcs.name });
          return c.json({ npcs: created }, 201);
        },
      )

      // Modifie un PNJ : nom, bloc, état en partie, notes, vaincu ou non.
      .patch(
        "/:id/npcs/:npcId",
        npcParam,
        zValidator(
          "json",
          z.object({
            name: nameSchema.optional(),
            data: z.unknown().optional(),
            state: z.unknown().optional(),
            notes: z.string().max(10_000).optional(),
            defeated: z.boolean().optional(),
          }),
        ),
        async (c) => {
          const { id, npcId } = c.req.valid("param");
          const campaign = await gmCampaign(id, c.get("userId"));
          if (!campaign) return c.json(notFound(), 404);
          const npc = await findNpc(id, npcId);
          if (!npc) return c.json(npcNotFound(), 404);
          const { name, data, state, notes, defeated } = c.req.valid("json");
          const changes: Partial<typeof campaignNpcs.$inferInsert> = {};
          if (name !== undefined) changes.name = name;
          if (notes !== undefined) changes.notes = notes;
          if (defeated !== undefined) changes.defeated = defeated;
          if (data !== undefined) {
            const parsed = parseData(campaign.system, name ?? npc.name, data);
            if (!parsed.ok) return c.json(invalid(parsed.issues), 400);
            changes.data = parsed.data;
          }
          if (state !== undefined) {
            const parsed = campaign.system.npc.stateSchema.safeParse(state);
            if (!parsed.success) return c.json(invalid(parsed.error.issues), 400);
            changes.state = parsed.data;
          }
          const [updated] = await db
            .update(campaignNpcs)
            .set({ ...changes, updatedAt: new Date() })
            .where(eq(campaignNpcs.id, npc.id))
            .returning(columns);
          return c.json({ npc: updated });
        },
      )

      // Copie un PNJ dans une autre campagne du même MJ et du même jeu.
      .post(
        "/:id/npcs/:npcId/copy",
        npcParam,
        zValidator("json", z.object({ campaignId: z.uuid() })),
        async (c) => {
          const { id, npcId } = c.req.valid("param");
          const userId = c.get("userId");
          const campaign = await gmCampaign(id, userId);
          if (!campaign) return c.json(notFound(), 404);
          const npc = await findNpc(id, npcId);
          if (!npc) return c.json(npcNotFound(), 404);
          const target = await gmCampaign(c.req.valid("json").campaignId, userId);
          if (!target) return c.json(notFound(), 404);
          if (target.systemId !== campaign.systemId) {
            return c.json(
              error("wrong-system", "Cette campagne n'est pas du même jeu que le PNJ."),
              400,
            );
          }
          const [copy] = await db
            .insert(campaignNpcs)
            .values({
              campaignId: target.id,
              name: npc.name,
              sourceId: npc.sourceId,
              sourceRevision: npc.sourceRevision,
              data: npc.data,
              state: npc.state,
              notes: npc.notes,
              defeated: npc.defeated,
            })
            .returning({ id: campaignNpcs.id });
          return c.json({ npc: copy }, 201);
        },
      )

      // Retire un PNJ de la campagne. Son modèle du workshop n'est pas touché.
      .delete("/:id/npcs/:npcId", npcParam, async (c) => {
        const { id, npcId } = c.req.valid("param");
        const campaign = await gmCampaign(id, c.get("userId"));
        if (!campaign) return c.json(notFound(), 404);
        const deleted = await db
          .delete(campaignNpcs)
          .where(and(eq(campaignNpcs.campaignId, id), eq(campaignNpcs.id, npcId)))
          .returning({ id: campaignNpcs.id });
        if (deleted.length === 0) return c.json(npcNotFound(), 404);
        return c.json({ deleted: true });
      })
  );
}
