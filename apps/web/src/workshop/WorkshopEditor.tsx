/**
 * Création et modification d'une entrée du workshop.
 *
 * - `/workshop/:systemId/new/:type` : nouvelle entrée, éventuellement copiée d'une autre
 *   (`?from=identifiant`, « dupliquer et adapter ») ;
 * - `/workshop/:systemId/entry/:id/edit` : nouvelle révision d'une entrée existante.
 *
 * Pendant la saisie du nom, les contenus aux noms proches sont proposés : on
 * évite ainsi de recréer ce qui existe déjà.
 */
import { useEffect, useState } from "react";
import { Link, redirect, useLoaderData, useNavigate, type LoaderFunctionArgs } from "react-router";
import { api, ApiError, type WorkshopSummary } from "../api.ts";
import { invalidateContent } from "../content.ts";
import { localize } from "../i18n.ts";
import { Portrait } from "../sheet/Portrait.tsx";
import { findWorkshopSystem, systemFromParams } from "../systems/index.ts";
import { Button, Card } from "../ui.tsx";
import { frenchText } from "./editors.tsx";
import { authorLabel } from "./labels.ts";
import { t } from "../translate.ts";

type Loaded = {
  systemId: string;
  mode: "create" | "edit";
  type: string;
  /** Entrée modifiée (`edit`) ou copiée (`create` avec `from`). */
  id?: string;
  name: string;
  tags: string[];
  data: unknown;
  /** Listes dont les éditeurs du système ont besoin. */
  options: unknown;
};

/** Le type est-il créable dans le workshop de ce système ? */
export function isEditable(systemId: string, type: string): boolean {
  return Boolean(
    findWorkshopSystem(systemId)?.workshop.types.some((option) => option.type === type),
  );
}

export async function newEntryLoader({ params, request }: LoaderFunctionArgs): Promise<Loaded> {
  const system = systemFromParams(params);
  const type = params.type ?? "";
  if (!isEditable(system.id, type)) throw redirect(`/workshop/${system.id}`);
  const from = new URL(request.url).searchParams.get("from");
  const options = await system.workshop.loadOptions();
  const base = { systemId: system.id, mode: "create" as const, type, options };
  if (from) {
    // Dupliquer et adapter : on part d'une copie de l'entrée choisie.
    const { entry } = await api.workshop.get(system.id, from);
    return {
      ...base,
      name: t("{0} (copie)", [localize(entry.name)]),
      tags: entry.tags,
      data: entry.data,
    };
  }
  return { ...base, name: "", tags: [], data: system.workshop.blank(type) };
}

export async function editEntryLoader({ params }: LoaderFunctionArgs): Promise<Loaded> {
  const system = systemFromParams(params);
  const { entry } = await api.workshop.get(system.id, params.id ?? "");
  if (!entry.mine || !isEditable(system.id, entry.type)) {
    throw redirect(`/workshop/${system.id}/entry/${encodeURIComponent(entry.id)}`);
  }
  return {
    systemId: system.id,
    mode: "edit",
    type: entry.type,
    id: entry.id,
    name: localize(entry.name),
    tags: entry.tags,
    data: entry.data,
    options: await system.workshop.loadOptions(),
  };
}

/** Entrées aux noms proches de celui saisi, contenu officiel compris. */
function useSimilar(systemId: string, type: string, name: string, exclude?: string) {
  const [similar, setSimilar] = useState<WorkshopSummary[]>([]);
  // Les mots courts (« de », « la ») ne disent rien de la ressemblance.
  const words = name
    .split(/\s+/)
    .filter((word) => word.length >= 4)
    .slice(0, 3);
  const key = words.join(" ");

  useEffect(() => {
    if (!key) return;
    const timer = setTimeout(() => {
      // Une recherche par mot : un nom proche partage au moins un mot significatif.
      Promise.all(
        key.split(" ").map((word) => api.workshop.list(systemId, { type, q: word, scope: "all" })),
      )
        .then((results) => {
          const found = new Map<string, WorkshopSummary>();
          for (const { entries } of results) {
            for (const entry of entries) if (entry.id !== exclude) found.set(entry.id, entry);
          }
          setSimilar([...found.values()].slice(0, 8));
        })
        .catch(() => setSimilar([]));
    }, 400);
    return () => clearTimeout(timer);
  }, [systemId, type, key, exclude]);

  // Sans mot significatif, rien à proposer, quel que soit le dernier résultat.
  return key ? similar : [];
}

export function WorkshopEditor() {
  const loaded = useLoaderData<Loaded>();
  const system = findWorkshopSystem(loaded.systemId)!;
  const { workshop } = system;
  const base = `/workshop/${system.id}`;
  const navigate = useNavigate();
  const [name, setName] = useState(loaded.name);
  const [tags, setTags] = useState(loaded.tags.join(", "));
  const [data, setData] = useState(loaded.data);
  const [publish, setPublish] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const similar = useSimilar(
    system.id,
    loaded.type,
    loaded.mode === "create" ? name : "",
    loaded.id,
  );

  const save = async () => {
    const problems = [
      ...(name.trim() ? [] : [t("Donnez un nom.")]),
      ...workshop.problems(loaded.type, data),
    ];
    setErrors(problems);
    if (problems.length > 0) return;

    const draft = {
      name: frenchText(name.trim()),
      data: workshop.normalize?.(loaded.type, data) ?? data,
      tags: tags
        .split(",")
        .map((tag) => tag.trim())
        .filter(Boolean),
    };
    setBusy(true);
    try {
      const saved =
        loaded.mode === "edit" && loaded.id
          ? await api.workshop.update(system.id, loaded.id, draft)
          : await api.workshop.create(system.id, {
              ...draft,
              type: loaded.type,
              visibility: publish ? "published" : "private",
            });
      // Les fiches rechargeront le contenu pour voir la nouvelle entrée.
      invalidateContent(system.id);
      await navigate(`${base}/entry/${encodeURIComponent(saved.id)}`);
    } catch (cause) {
      if (cause instanceof ApiError) {
        // Erreurs de validation du serveur : chemin du champ et message.
        const issues = (cause.body as { issues?: { path: (string | number)[]; message: string }[] })
          ?.issues;
        setErrors(
          issues?.length
            ? issues.map((issue) => `${issue.path.join(" › ")} : ${issue.message}`)
            : [cause.message],
        );
      } else {
        setErrors([t("Le serveur ne répond pas. Réessayez plus tard.")]);
      }
    } finally {
      setBusy(false);
    }
  };

  const fieldClass = "rounded-field border border-line-strong px-2 py-1 text-sm";
  // Image facultative (monstres, PNJ), rangée dans les données de l'entrée.
  const withImage = workshop.imageTypes?.includes(loaded.type) ?? false;
  const image = (data as { image?: string }).image;
  const setImage = (value: string) => {
    const next = { ...(data as { image?: string }) };
    if (value) next.image = value;
    else delete next.image;
    setData(next);
  };

  return (
    <main className="mx-auto max-w-4xl p-6">
      <p className="mb-2 text-sm">
        <Link to={base} className="text-muted hover:text-ink">
          {t("← Workshop")}
        </Link>
      </p>
      <h1 className="mb-4 text-2xl font-bold">
        {loaded.mode === "edit"
          ? t("Modifier : {0}", [loaded.name])
          : (workshop.types.find((option) => option.type === loaded.type)?.newTitle ??
            t("Nouveau contenu"))}
      </h1>

      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[1fr_16rem]">
        <Card className="flex flex-col gap-3">
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium">{t("Nom")}</span>
            <input
              aria-label={t("Nom")}
              className={`${fieldClass} text-base`}
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium">{t("Mots-clés")}</span>
            <input
              aria-label={t("Mots-clés")}
              className={fieldClass}
              placeholder={t("maison, campagne, protection")}
              value={tags}
              onChange={(event) => setTags(event.target.value)}
            />
          </label>
          {withImage && (
            <div className="flex flex-col gap-1 text-sm">
              <span className="font-medium">{t("Image (facultative)")}</span>
              <Portrait value={image} name={name} onChange={setImage} size="lg" />
            </div>
          )}
          <hr className="border-line" />
          <workshop.Editor
            type={loaded.type}
            data={data}
            onChange={setData}
            options={loaded.options}
          />
          <hr className="border-line" />
          {loaded.mode === "create" && (
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={publish}
                onChange={(event) => setPublish(event.target.checked)}
              />
              {t("Publier tout de suite (sinon, l'entrée reste privée : vous seul la voyez)")}
            </label>
          )}
          {loaded.mode === "edit" && (
            <p className="text-xs text-muted">
              {t(
                "L'enregistrement crée une nouvelle version. Les fiches qui utilisent l'ancienne la gardent, et proposent la mise à jour.",
              )}
            </p>
          )}
          {errors.length > 0 && (
            <ul role="alert" className="text-sm text-danger">
              {errors.map((message) => (
                <li key={message}>{message}</li>
              ))}
            </ul>
          )}
          <div className="flex gap-2">
            <Button variant="primary" onClick={save} disabled={busy}>
              {busy ? t("Un instant…") : t("Enregistrer")}
            </Button>
            <Button variant="ghost" onClick={() => navigate(-1)}>
              {t("Fermer sans enregistrer")}
            </Button>
          </div>
        </Card>

        {loaded.mode === "create" && (
          <Card>
            <p className="mb-1 text-sm font-medium">{t("Existe peut-être déjà")}</p>
            {similar.length === 0 ? (
              <p className="text-xs text-muted">
                {t("Les contenus aux noms proches apparaîtront ici pendant la saisie du nom.")}
              </p>
            ) : (
              <ul className="text-sm">
                {similar.map((entry) => (
                  <li key={entry.id} className="border-b border-line py-1 last:border-b-0">
                    <Link
                      to={`${base}/entry/${encodeURIComponent(entry.id)}`}
                      target="_blank"
                      className="underline"
                    >
                      {localize(entry.name)}
                    </Link>
                    <span className="block text-xs text-muted">
                      {authorLabel(entry, workshop.officialLabel)}
                    </span>
                    <Link
                      to={`${base}/new/${entry.type}?from=${encodeURIComponent(entry.id)}`}
                      reloadDocument
                      className="text-xs text-ink-soft hover:text-ink"
                    >
                      {t("Dupliquer et adapter")}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        )}
      </div>
    </main>
  );
}
