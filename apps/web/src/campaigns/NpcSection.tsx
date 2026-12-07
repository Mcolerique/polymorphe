/**
 * Les PNJ d'une campagne, sur sa page : réservés au MJ.
 *
 * Le MJ ajoute des exemplaires d'un modèle du workshop (numérotés par l'API),
 * ou saisit un PNJ pour la campagne. Chaque PNJ se déplie : image, bloc de
 * statistiques, état en partie, notes, et ce que l'on peut en faire (vaincu,
 * copie dans une autre campagne, retrait). Les changements s'enregistrent
 * aussitôt.
 */
import { useEffect, useState } from "react";
import { Link, useRevalidator } from "react-router";
import {
  api,
  ApiError,
  type Campaign,
  type CampaignNpc,
  type CampaignSummary,
  type NpcChanges,
  type WorkshopSummary,
} from "../api.ts";
import { localize } from "../i18n.ts";
import { OVERLAY, useSuggestions } from "../sheet/EntryPicker.tsx";
import type { NpcModule } from "../systems/types.ts";
import { t } from "../translate.ts";
import { Button, Card, CommitInput, CommitTextArea, cx, SectionTitle, Select } from "../ui.tsx";
import { authorLabel } from "../workshop/labels.ts";

/** Message d'une erreur d'action, à afficher près du bouton. */
const messageOf = (cause: unknown) =>
  cause instanceof ApiError ? cause.message : t("Le serveur ne répond pas.");

/** Image d'un bloc de PNJ, s'il en a une. */
const imageOf = (data: unknown) => (data as { image?: string }).image;

/** Délai après la dernière frappe avant de lancer la recherche. */
const SEARCH_DELAY = 300;

/**
 * Modèles du workshop pour une recherche : ceux du MJ sans recherche, tout le
 * workshop visible (contenu officiel compris) avec. La recherche se fait sur
 * le serveur : le SRD compte plus de monstres qu'une liste n'en renvoie.
 */
function useModels(systemId: string, type: string, query: string) {
  const [found, setFound] = useState<{ query: string; models: WorkshopSummary[] }>();
  const q = query.trim();
  useEffect(() => {
    let current = true;
    const timer = setTimeout(
      () => {
        api.workshop
          .list(systemId, q ? { type, q, scope: "all" } : { type, scope: "mine" })
          .then(({ entries }) => current && setFound({ query: q, models: entries.slice(0, 20) }))
          .catch(() => current && setFound({ query: q, models: [] }));
      },
      q ? SEARCH_DELAY : 0,
    );
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [systemId, type, q]);
  // Un résultat d'une autre recherche ne s'affiche pas.
  return found?.query === q ? found.models : undefined;
}

/** Ajouter des exemplaires d'un modèle, ou créer un PNJ pour la campagne. */
function AddNpcs({
  campaign,
  module,
  officialLabel,
}: {
  campaign: Campaign;
  module: NpcModule;
  officialLabel: string;
}) {
  const revalidator = useRevalidator();
  const [query, setQuery] = useState("");
  const [count, setCount] = useState(1);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const models = useModels(campaign.systemId, module.type, query);
  const suggestions = useSuggestions();

  const add = async (model: WorkshopSummary) => {
    setError("");
    setMessage("");
    try {
      const created = await api.campaigns.addNpcs(campaign.id, {
        from: { id: model.id },
        name: localize(model.name),
        count,
      });
      setMessage(t("Ajouté : {0}", [created.map((npc) => npc.name).join(", ")]));
      await revalidator.revalidate();
    } catch (cause) {
      setError(messageOf(cause));
    }
  };

  const fieldClass =
    "rounded-field border border-line-strong bg-surface px-2 py-1 focus:border-focus focus:outline-none";

  return (
    <div className="mb-3 flex flex-col gap-2 text-sm">
      {/* Les suggestions ne s'affichent que pendant la recherche (focus dans le bloc). */}
      <div {...suggestions.container} className="relative">
        <div className="flex flex-wrap items-end gap-2">
          <label className="flex min-w-48 flex-1 flex-col gap-1">
            <span className="font-medium">{t("Ajouter depuis le workshop")}</span>
            <input
              type="search"
              aria-label={t("Chercher un modèle du workshop")}
              placeholder={t("Chercher un modèle du workshop")}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              className={fieldClass}
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="font-medium">{t("Exemplaires")}</span>
            <input
              type="number"
              min={1}
              max={20}
              value={count}
              onChange={(event) =>
                setCount(Math.min(20, Math.max(1, Number.parseInt(event.target.value, 10) || 1)))
              }
              className={cx(fieldClass, "w-20 text-right tabular-nums")}
            />
          </label>
        </div>
        {suggestions.open && (
          <div {...suggestions.list} className={OVERLAY}>
            {models === undefined ? (
              <p className="px-2 py-1 text-muted">{t("Recherche…")}</p>
            ) : models.length === 0 ? (
              <p className="px-2 py-1 text-muted">
                {query.trim()
                  ? t("Aucun modèle ne correspond.")
                  : t("Cherchez un modèle par son nom : vos propres modèles s'affichent ici.")}
              </p>
            ) : (
              <ul className="max-h-72 overflow-y-auto">
                {models.map((model) => (
                  <li
                    key={model.id}
                    className="flex items-center gap-2 border-b border-line px-2 py-1 last:border-b-0"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block truncate">{localize(model.name)}</span>
                      <span className="block truncate text-xs text-muted">
                        {authorLabel(model, officialLabel)}
                      </span>
                    </span>
                    <Button
                      aria-label={t("Ajouter {0}", [localize(model.name)])}
                      onClick={() => void add(model)}
                    >
                      {t("Ajouter")}
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>
      <Link
        to={`/campaigns/${campaign.id}/npcs/new`}
        className="self-start underline hover:text-accent"
      >
        {t("Créer un PNJ pour cette campagne")}
      </Link>
      {message && <p className="text-muted">{message}</p>}
      {error && (
        <p role="alert" className="text-danger">
          {error}
        </p>
      )}
    </div>
  );
}

/** Un PNJ : une ligne de résumé, qui se déplie sur tout ce que le MJ en fait. */
function NpcCard({
  campaign,
  npc: initial,
  module,
  targets,
}: {
  campaign: Campaign;
  npc: CampaignNpc;
  module: NpcModule;
  /** Les autres campagnes du MJ, du même jeu, où le copier. */
  targets: readonly CampaignSummary[];
}) {
  const revalidator = useRevalidator();
  // Copie locale : chaque changement s'affiche tout de suite, puis s'enregistre.
  const [npc, setNpc] = useState(initial);
  const [open, setOpen] = useState(false);
  const [target, setTarget] = useState(targets[0]?.id ?? "");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const image = imageOf(npc.data);
  const { Block, State } = module;

  const save = async (changes: NpcChanges) => {
    const previous = npc;
    setNpc({ ...npc, ...changes });
    setError("");
    try {
      setNpc(await api.campaigns.updateNpc(campaign.id, npc.id, changes));
    } catch (cause) {
      // L'enregistrement a échoué : on revient à ce que le serveur connaît.
      setNpc(previous);
      setError(messageOf(cause));
    }
  };

  const copy = async () => {
    setError("");
    setMessage("");
    try {
      await api.campaigns.copyNpc(campaign.id, npc.id, target);
      const name = targets.find((other) => other.id === target)?.name ?? "";
      setMessage(t("Copié dans {0}.", [name]));
    } catch (cause) {
      setError(messageOf(cause));
    }
  };

  const remove = async () => {
    if (
      !window.confirm(
        t("Retirer {0} de la campagne ? Son état et ses notes seront perdus.", [npc.name]),
      )
    ) {
      return;
    }
    try {
      await api.campaigns.removeNpc(campaign.id, npc.id);
      await revalidator.revalidate();
    } catch (cause) {
      setError(messageOf(cause));
    }
  };

  return (
    <li className={cx("border-b border-line py-2 last:border-b-0", npc.defeated && "opacity-60")}>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="flex w-full items-center gap-3 text-left"
      >
        {image ? (
          <img
            src={image}
            alt=""
            className="h-12 w-12 shrink-0 rounded-card border border-line object-cover"
          />
        ) : (
          <span
            aria-hidden
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-card border border-line bg-surface-2 text-lg font-bold text-muted"
          >
            {npc.name.charAt(0).toUpperCase()}
          </span>
        )}
        <span className="min-w-0 flex-1">
          <span className={cx("block font-medium", npc.defeated && "line-through")}>
            {npc.name}
            {npc.defeated && <span className="sr-only"> {t("(vaincu)")}</span>}
          </span>
          <span className="block truncate text-xs text-muted">
            {npc.defeated ? t("Vaincu") : module.summary(npc.data, npc.state)}
          </span>
        </span>
        <span aria-hidden className="text-muted">
          {open ? "▾" : "▸"}
        </span>
      </button>

      {open && (
        <div className="mt-3 flex flex-col gap-3">
          {image && (
            <img
              src={image}
              alt={t("Image de {0}", [npc.name])}
              className="max-h-64 w-full rounded-card border border-line object-contain sm:w-64"
            />
          )}
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium">{t("Nom en partie")}</span>
            <CommitInput
              aria-label={t("Nom en partie")}
              value={npc.name}
              onCommit={(name) => name.trim() && void save({ name: name.trim() })}
            />
          </label>

          <div>
            <SectionTitle>{t("En partie")}</SectionTitle>
            <State data={npc.data} state={npc.state} onChange={(state) => void save({ state })} />
          </div>

          <div>
            <SectionTitle>{t("Notes")}</SectionTitle>
            <CommitTextArea
              aria-label={t("Notes sur {0}", [npc.name])}
              rows={3}
              value={npc.notes}
              onCommit={(notes) => void save({ notes })}
            />
          </div>

          <div>
            <SectionTitle
              aside={
                npc.sourceId && (
                  <Link
                    to={`/workshop/${campaign.systemId}/entry/${encodeURIComponent(npc.sourceId)}?revision=${npc.sourceRevision}`}
                    className="text-xs text-muted underline hover:text-ink"
                  >
                    {t("Modèle du workshop, version {0}", [npc.sourceRevision ?? 1])}
                  </Link>
                )
              }
            >
              {t("Bloc de statistiques")}
            </SectionTitle>
            <Block data={npc.data} />
          </div>

          <div className="flex flex-wrap items-center gap-2 border-t border-line pt-3">
            <Button variant="primary" onClick={() => void save({ defeated: !npc.defeated })}>
              {npc.defeated ? t("Remettre en jeu") : t("Marquer vaincu")}
            </Button>
            <Link
              to={`/campaigns/${campaign.id}/npcs/${npc.id}/edit`}
              className="rounded-control border border-line-strong bg-surface px-2.5 py-1 text-sm hover:bg-surface-2"
            >
              {t("Modifier le bloc")}
            </Link>
            <Button variant="ghost" className="text-danger" onClick={() => void remove()}>
              {t("Retirer de la campagne")}
            </Button>
          </div>
          {targets.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <Select
                aria-label={t("Campagne où copier {0}", [npc.name])}
                value={target}
                onChange={setTarget}
                options={targets.map((other) => ({ value: other.id, label: other.name }))}
              />
              <Button onClick={() => void copy()}>{t("Copier dans cette campagne")}</Button>
            </div>
          )}
          {message && <p className="text-sm text-muted">{message}</p>}
        </div>
      )}
      {error && (
        <p role="alert" className="mt-1 text-sm text-danger">
          {error}
        </p>
      )}
    </li>
  );
}

/** La section des PNJ, sur la page d'une campagne que l'on mène. */
export function NpcSection({
  campaign,
  npcs,
  targets,
  module,
  officialLabel,
}: {
  campaign: Campaign;
  npcs: readonly CampaignNpc[];
  targets: readonly CampaignSummary[];
  module: NpcModule;
  officialLabel: string;
}) {
  // Les PNJ en jeu d'abord, les vaincus ensuite.
  const sorted = [...npcs.filter((npc) => !npc.defeated), ...npcs.filter((npc) => npc.defeated)];
  return (
    <Card className="mt-4">
      <SectionTitle aside={<span className="text-muted">{t("Vous seul les voyez")}</span>}>
        {t("PNJ")}
      </SectionTitle>
      <AddNpcs campaign={campaign} module={module} officialLabel={officialLabel} />
      {sorted.length === 0 ? (
        <p className="text-sm text-muted">{t("Aucun PNJ pour l'instant.")}</p>
      ) : (
        <ul className="text-sm">
          {sorted.map((npc) => (
            <NpcCard key={npc.id} campaign={campaign} npc={npc} module={module} targets={targets} />
          ))}
        </ul>
      )}
    </Card>
  );
}
