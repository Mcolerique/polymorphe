/**
 * Campagnes : la liste (celles que l'on mène, celles où l'on joue), la page
 * d'une campagne, et la page d'un lien pour rejoindre une table.
 *
 * Le MJ partage le lien de sa campagne ; un joueur qui l'ouvre choisit
 * lesquels de ses personnages du même système il inscrit. Le MJ lit ensuite
 * leurs fiches en lecture seule (voir CampaignSheetPage.tsx).
 */
import { useState, type FormEvent } from "react";
import {
  Link,
  redirect,
  useLoaderData,
  useNavigate,
  useRevalidator,
  type LoaderFunctionArgs,
} from "react-router";
import {
  api,
  ApiError,
  type Campaign,
  type CampaignCharacter,
  type CampaignSummary,
} from "../api.ts";
import { LinkBox } from "../pages/LinkBox.tsx";
import { findSystem, systemName, SYSTEMS } from "../systems/index.ts";
import { useSystemTheme } from "../theme/theme.ts";
import { LOCALE, t } from "../translate.ts";
import { Button, Card, SectionTitle } from "../ui.tsx";
import { NpcSection } from "./NpcSection.tsx";

const date = (value: string) => new Date(value).toLocaleDateString(LOCALE);

/** Message d'une erreur d'action, à afficher sous le bouton. */
const messageOf = (cause: unknown) =>
  cause instanceof ApiError ? cause.message : t("Le serveur ne répond pas.");

/** Adresse complète d'un lien pour rejoindre une table. */
const joinLink = (code: string) => `${window.location.origin}/join/${code}`;

// ── Liste ──

export async function campaignsLoader(): Promise<CampaignSummary[]> {
  return api.campaigns.list();
}

/** Une campagne de la liste, aux couleurs de son jeu. */
function CampaignCard({ campaign }: { campaign: CampaignSummary }) {
  return (
    <li
      data-system={campaign.systemId}
      className="pm-card overflow-hidden rounded-card border border-line bg-surface text-ink"
    >
      <Link
        to={`/campaigns/${campaign.id}`}
        className="flex flex-col gap-1 px-4 py-3 hover:bg-surface-2"
      >
        <span className="pm-display truncate text-xl font-bold">{campaign.name}</span>
        <span className="pm-display text-xs tracking-wider text-accent uppercase">
          {campaign.gm
            ? campaign.characterCount > 1
              ? t("{0} · {1} personnages", [systemName(campaign.systemId), campaign.characterCount])
              : t("{0} · {1} personnage", [systemName(campaign.systemId), campaign.characterCount])
            : t("{0} · MJ : {1}", [systemName(campaign.systemId), campaign.gmName])}
        </span>
      </Link>
    </li>
  );
}

/** Formulaire de création d'une campagne : un nom et un jeu. */
function CreateCampaign() {
  const navigate = useNavigate();
  const [name, setName] = useState("");
  const [systemId, setSystemId] = useState(SYSTEMS[0]!.id);
  const [error, setError] = useState("");

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError("");
    try {
      const { id } = await api.campaigns.create({ name, systemId });
      await navigate(`/campaigns/${id}`);
    } catch (cause) {
      setError(messageOf(cause));
    }
  };

  return (
    <Card className="mb-6">
      <SectionTitle>{t("Nouvelle campagne")}</SectionTitle>
      <form onSubmit={submit} className="flex flex-wrap items-end gap-2">
        <label className="flex min-w-48 flex-1 flex-col gap-1 text-sm">
          <span className="font-medium">{t("Nom de la campagne")}</span>
          <input
            value={name}
            onChange={(event) => setName(event.target.value)}
            required
            maxLength={80}
            className="rounded-field border border-line-strong bg-surface px-2 py-1 focus:border-focus focus:outline-none"
          />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-medium">{t("Jeu")}</span>
          <select
            value={systemId}
            onChange={(event) => setSystemId(event.target.value)}
            className="rounded-field border border-line-strong bg-surface px-2 py-1 focus:border-focus focus:outline-none"
          >
            {SYSTEMS.map((system) => (
              <option key={system.id} value={system.id}>
                {system.name}
              </option>
            ))}
          </select>
        </label>
        <Button variant="primary" type="submit">
          {t("Créer la campagne")}
        </Button>
      </form>
      {error && (
        <p role="alert" className="mt-2 text-sm text-danger">
          {error}
        </p>
      )}
    </Card>
  );
}

export function CampaignsPage() {
  const campaigns = useLoaderData<typeof campaignsLoader>();
  const running = campaigns.filter((campaign) => campaign.gm);
  const playing = campaigns.filter((campaign) => !campaign.gm);

  return (
    <main className="mx-auto max-w-5xl p-6">
      <header className="mb-6">
        <h1 className="text-2xl font-bold">{t("Campagnes")}</h1>
        <p className="text-sm text-muted">
          {t(
            "Menez une table : vos joueurs la rejoignent par un lien, et vous voyez leurs fiches.",
          )}
        </p>
      </header>

      <CreateCampaign />

      <h2 className="mb-2 text-lg font-bold">{t("Vous menez")}</h2>
      {running.length === 0 ? (
        <p className="mb-6 text-sm text-muted">{t("Aucune campagne pour l'instant.")}</p>
      ) : (
        <ul className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {running.map((campaign) => (
            <CampaignCard key={campaign.id} campaign={campaign} />
          ))}
        </ul>
      )}

      <h2 className="mb-2 text-lg font-bold">{t("Vous jouez")}</h2>
      {playing.length === 0 ? (
        <p className="text-sm text-muted">
          {t("Pour rejoindre une table, ouvrez le lien que vous a donné son MJ.")}
        </p>
      ) : (
        <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {playing.map((campaign) => (
            <CampaignCard key={campaign.id} campaign={campaign} />
          ))}
        </ul>
      )}
    </main>
  );
}

// ── Une campagne ──

export async function campaignLoader({ params }: LoaderFunctionArgs) {
  const loaded = await api.campaigns.get(params.id ?? "");
  const { campaign } = loaded;
  // Les PNJ ne concernent que le MJ ; un joueur n'y a pas accès.
  if (!campaign.gm || !findSystem(campaign.systemId)?.npcs) return { ...loaded, npcs: null };
  const [list, campaigns] = await Promise.all([
    api.campaigns.npcs(campaign.id),
    api.campaigns.list(),
  ]);
  return {
    ...loaded,
    npcs: {
      list,
      // Les autres tables du MJ, du même jeu : on peut y copier un PNJ.
      targets: campaigns.filter(
        (other) => other.gm && other.systemId === campaign.systemId && other.id !== campaign.id,
      ),
    },
  };
}

/** Le lien pour rejoindre la table, que le MJ copie ou remplace. */
function JoinLinkCard({ campaign }: { campaign: Campaign }) {
  const revalidator = useRevalidator();
  const [error, setError] = useState("");

  const renew = async () => {
    if (
      !window.confirm(
        t(
          "Changer le lien ? L'ancien ne permettra plus de rejoindre la table. Les personnages déjà inscrits restent.",
        ),
      )
    ) {
      return;
    }
    setError("");
    try {
      await api.campaigns.newCode(campaign.id);
      await revalidator.revalidate();
    } catch (cause) {
      setError(messageOf(cause));
    }
  };

  return (
    <Card className="mb-4">
      <SectionTitle>{t("Inviter des joueurs")}</SectionTitle>
      <p className="text-sm text-ink-soft">
        {t(
          "Envoyez ce lien à vos joueurs : en l'ouvrant, chacun choisit les personnages qu'il inscrit à la table.",
        )}
      </p>
      {campaign.joinCode && <LinkBox key={campaign.joinCode} link={joinLink(campaign.joinCode)} />}
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <Button variant="ghost" onClick={() => void renew()}>
          {t("Changer le lien")}
        </Button>
        {error && <span className="text-sm text-danger">{error}</span>}
      </div>
    </Card>
  );
}

/** Un personnage de la table, avec ce que l'on peut en faire. */
function TableRow({
  campaign,
  character,
  leaves,
}: {
  campaign: Campaign;
  character: CampaignCharacter;
  /** Vrai si c'est le dernier personnage du joueur : le retirer, c'est quitter la table. */
  leaves: boolean;
}) {
  const revalidator = useRevalidator();
  const navigate = useNavigate();
  const [error, setError] = useState("");
  const name = character.name || t("Sans nom");

  const remove = async () => {
    const question = character.mine
      ? t("Retirer {0} de la table ? Le personnage lui-même n'est pas touché.", [name])
      : t("Retirer {0} de la table ? Le personnage reste à son joueur.", [name]);
    if (!window.confirm(question)) return;
    setError("");
    try {
      await api.campaigns.removeCharacter(campaign.id, character.id);
      // Un joueur qui retire son dernier personnage ne voit plus la table.
      if (leaves) await navigate("/campaigns");
      else await revalidator.revalidate();
    } catch (cause) {
      setError(messageOf(cause));
    }
  };

  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-line py-2 last:border-b-0">
      <span className="min-w-40 flex-1">
        {/* Le MJ ouvre la fiche en lecture ; un joueur, la sienne seulement. */}
        {campaign.gm ? (
          <Link
            to={`/campaigns/${campaign.id}/characters/${character.id}`}
            className="font-medium underline hover:text-accent"
          >
            {name}
          </Link>
        ) : character.mine ? (
          <Link
            to={`/characters/${character.id}`}
            className="font-medium underline hover:text-accent"
          >
            {name}
          </Link>
        ) : (
          <span className="font-medium">{name}</span>
        )}{" "}
        <span className="text-xs text-muted">
          {t("joué par {0} · modifié le {1}", [character.ownerName, date(character.updatedAt)])}
        </span>
      </span>
      {(campaign.gm || character.mine) && (
        <Button variant="ghost" className="text-xs text-muted" onClick={() => void remove()}>
          {t("Retirer de la table")}
        </Button>
      )}
      {error && <span className="w-full text-sm text-danger">{error}</span>}
    </li>
  );
}

/** Renommer ou supprimer la campagne : réservé au MJ. */
function CampaignSettings({ campaign }: { campaign: Campaign }) {
  const revalidator = useRevalidator();
  const navigate = useNavigate();
  const [name, setName] = useState(campaign.name);
  const [error, setError] = useState("");

  const rename = async (event: FormEvent) => {
    event.preventDefault();
    setError("");
    try {
      await api.campaigns.rename(campaign.id, name);
      await revalidator.revalidate();
    } catch (cause) {
      setError(messageOf(cause));
    }
  };

  const remove = async () => {
    if (
      !window.confirm(
        t("Supprimer la campagne {0} ? Les personnages de la table restent à leurs joueurs.", [
          campaign.name,
        ]),
      )
    ) {
      return;
    }
    try {
      await api.campaigns.remove(campaign.id);
      await navigate("/campaigns");
    } catch (cause) {
      setError(messageOf(cause));
    }
  };

  return (
    <Card className="mt-4">
      <SectionTitle>{t("Réglages")}</SectionTitle>
      <form onSubmit={rename} className="flex flex-wrap items-end gap-2">
        <label className="flex min-w-48 flex-1 flex-col gap-1 text-sm">
          <span className="font-medium">{t("Nom de la campagne")}</span>
          <input
            value={name}
            onChange={(event) => setName(event.target.value)}
            required
            maxLength={80}
            className="rounded-field border border-line-strong bg-surface px-2 py-1 focus:border-focus focus:outline-none"
          />
        </label>
        <Button type="submit" disabled={name.trim() === campaign.name}>
          {t("Renommer")}
        </Button>
        <Button variant="ghost" className="text-danger" onClick={() => void remove()}>
          {t("Supprimer la campagne")}
        </Button>
      </form>
      {error && (
        <p role="alert" className="mt-2 text-sm text-danger">
          {error}
        </p>
      )}
    </Card>
  );
}

export function CampaignPage() {
  const { campaign, characters, npcs } = useLoaderData<typeof campaignLoader>();
  // La page prend l'ambiance du jeu de la table.
  useSystemTheme(campaign.systemId);
  const system = findSystem(campaign.systemId);

  return (
    <main className="mx-auto max-w-3xl p-4 md:p-6">
      <Link to="/campaigns" className="text-sm text-muted hover:text-ink">
        {t("← Campagnes")}
      </Link>
      <header className="mt-2 mb-4">
        <h1 className="pm-display text-2xl font-bold">{campaign.name}</h1>
        <p className="pm-display text-xs tracking-wider text-accent uppercase">
          {campaign.gm
            ? t("{0} · vous êtes le MJ", [systemName(campaign.systemId)])
            : t("{0} · MJ : {1}", [systemName(campaign.systemId), campaign.gmName])}
        </p>
      </header>

      {campaign.gm && <JoinLinkCard campaign={campaign} />}

      <Card>
        <SectionTitle>{t("La table")}</SectionTitle>
        {characters.length === 0 ? (
          <p className="text-sm text-muted">
            {t(
              "Aucun personnage pour l'instant. Ils apparaîtront ici quand vos joueurs auront ouvert le lien.",
            )}
          </p>
        ) : (
          <ul className="text-sm">
            {characters.map((character) => (
              <TableRow
                key={character.id}
                campaign={campaign}
                character={character}
                leaves={
                  !campaign.gm &&
                  character.mine &&
                  characters.filter((other) => other.mine).length === 1
                }
              />
            ))}
          </ul>
        )}
      </Card>

      {npcs && system?.npcs && (
        <NpcSection
          campaign={campaign}
          npcs={npcs.list}
          targets={npcs.targets}
          module={system.npcs}
          officialLabel={system.workshop?.officialLabel ?? ""}
        />
      )}

      {campaign.gm && <CampaignSettings key={campaign.name} campaign={campaign} />}
    </main>
  );
}

// ── Rejoindre ──

/** La campagne du lien et les personnages que l'on peut y inscrire. */
export async function joinLoader({ params }: LoaderFunctionArgs) {
  const code = params.code ?? "";
  let campaign;
  try {
    campaign = await api.campaigns.invite(code);
  } catch (cause) {
    if (cause instanceof ApiError && cause.status === 404)
      return { code, campaign: null, characters: [] };
    throw cause;
  }
  // Le MJ qui ouvre son propre lien arrive sur sa campagne.
  if (campaign.gm) throw redirect(`/campaigns/${campaign.id}`);
  const characters = (await api.listCharacters()).filter(
    (character) => character.systemId === campaign.systemId,
  );
  return { code, campaign, characters };
}

export function JoinPage() {
  const { code, campaign, characters } = useLoaderData<typeof joinLoader>();
  const navigate = useNavigate();
  const [chosen, setChosen] = useState<string[]>([]);
  const [error, setError] = useState("");
  useSystemTheme(campaign?.systemId);

  if (!campaign) {
    return (
      <main className="mx-auto max-w-md p-6 pt-16 text-center">
        <h1 className="text-xl font-bold">{t("Lien expiré")}</h1>
        <p className="mt-2 text-sm text-ink-soft">
          {t("Ce lien de campagne n'est plus valable. Demandez-en un nouveau à votre MJ.")}
        </p>
      </main>
    );
  }

  // L'assistant de création, qui inscrira le personnage à la table.
  const createHere = `/characters/new/${campaign.systemId}?join=${encodeURIComponent(code)}`;

  const toggle = (id: string) =>
    setChosen(chosen.includes(id) ? chosen.filter((other) => other !== id) : [...chosen, id]);

  const join = async (event: FormEvent) => {
    event.preventDefault();
    setError("");
    try {
      await api.campaigns.join(code, chosen);
      await navigate(`/campaigns/${campaign.id}`);
    } catch (cause) {
      setError(messageOf(cause));
    }
  };

  return (
    <main className="mx-auto max-w-md p-6 pt-10">
      <Card className="p-5">
        <h1 className="pm-display text-xl font-bold">{campaign.name}</h1>
        <p className="pm-display mb-4 text-xs tracking-wider text-accent uppercase">
          {t("{0} · MJ : {1}", [systemName(campaign.systemId), campaign.gmName])}
        </p>
        {characters.length === 0 ? (
          <>
            <p className="text-sm text-ink-soft">
              {t(
                "Vous n'avez pas encore de personnage pour {0}. Créez-en un : il rejoindra la table dès sa création.",
                [systemName(campaign.systemId)],
              )}
            </p>
            <Link to={createHere} className="mt-3 inline-block text-sm underline hover:text-accent">
              {t("Créer un personnage")}
            </Link>
          </>
        ) : (
          <form onSubmit={join} className="flex flex-col gap-3">
            <fieldset className="flex flex-col gap-1 text-sm">
              <legend className="mb-1 font-medium">
                {t("Quels personnages inscrire à la table ?")}
              </legend>
              {characters.map((character) => (
                <label key={character.id} className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={chosen.includes(character.id)}
                    onChange={() => toggle(character.id)}
                  />
                  {character.name || t("Sans nom")}
                </label>
              ))}
            </fieldset>
            <p className="text-xs text-muted">
              {t("Le MJ pourra lire leurs fiches, sans pouvoir les modifier.")}
            </p>
            {error && (
              <p role="alert" className="text-sm text-danger">
                {error}
              </p>
            )}
            <Button variant="primary" type="submit" disabled={chosen.length === 0}>
              {t("Rejoindre la table")}
            </Button>
            <Link to={createHere} className="text-center text-sm underline hover:text-accent">
              {t("Ou créer un nouveau personnage pour cette table")}
            </Link>
          </form>
        )}
      </Card>
    </main>
  );
}
