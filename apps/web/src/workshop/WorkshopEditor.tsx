/**
 * Création et modification d'une entrée du workshop.
 *
 * - `/workshop/new/:type` : nouvelle entrée, éventuellement copiée d'une autre
 *   (`?from=identifiant`, « dupliquer et adapter ») ;
 * - `/workshop/entry/:id/edit` : nouvelle révision d'une entrée existante.
 *
 * Pendant la saisie du nom, les contenus aux noms proches sont proposés : on
 * évite ainsi de recréer ce qui existe déjà.
 */
import { useEffect, useState } from "react";
import { Link, redirect, useLoaderData, useNavigate, type LoaderFunctionArgs } from "react-router";
import type { Effect } from "@polymorphe/dnd5e";
import { api, ApiError, type WorkshopSummary } from "../api.ts";
import { invalidateContent, loadContent } from "../content.ts";
import { localize } from "../i18n.ts";
import { Button, Card } from "../ui.tsx";
import {
  blankItem,
  blankSpell,
  frenchText,
  ItemEditor,
  SpellEditor,
  type ItemData,
  type SpellData,
} from "./editors.tsx";
import { effectProblems } from "./EffectsEditor.tsx";
import { featureProblems } from "./FeaturesEditor.tsx";
import { blankMonster, MonsterEditor, monsterProblems, type MonsterData } from "./monsters.tsx";
import { authorLabel, SYSTEM_ID } from "./labels.ts";
import {
  blankRace,
  blankSubrace,
  RaceEditor,
  SubraceEditor,
  type RaceData,
  type SubraceData,
} from "./raceEditors.tsx";

/** Titre de la page de création, selon le type. */
const NEW_TITLES: Record<string, string> = {
  item: "Nouvel objet",
  spell: "Nouveau sort",
  race: "Nouvelle race",
  subrace: "Nouvelle sous-race",
  monster: "Nouveau monstre",
};

/** Types que l'éditeur sait créer. */
export const EDITABLE = ["item", "spell", "race", "subrace", "monster"];

/** Données d'une entrée neuve, selon son type. */
function blankData(type: string): unknown {
  if (type === "spell") return blankSpell();
  if (type === "race") return blankRace();
  if (type === "subrace") return blankSubrace();
  if (type === "monster") return blankMonster();
  return blankItem();
}

type Loaded = {
  mode: "create" | "edit";
  type: string;
  /** Entrée modifiée (`edit`) ou copiée (`create` avec `from`). */
  id?: string;
  name: string;
  tags: string[];
  data: unknown;
  /** Classes du contenu, pour l'éditeur de sorts. */
  classes: { value: string; label: string }[];
  /** Races du contenu, pour l'éditeur de sous-races. */
  races: { value: string; label: string }[];
};

/** Options d'une liste déroulante pour les entrées d'un type du contenu. */
async function optionsOf(type: string) {
  const content = await loadContent(SYSTEM_ID);
  return content
    .filter((entry) => entry.type === type)
    .map((entry) => ({ value: entry.id, label: localize(entry.name) }))
    .sort((a, b) => a.label.localeCompare(b.label, "fr"));
}

/** Listes dont les éditeurs ont besoin. */
async function lists() {
  const [classes, races] = await Promise.all([optionsOf("class"), optionsOf("race")]);
  return { classes, races };
}

export async function newEntryLoader({ params, request }: LoaderFunctionArgs): Promise<Loaded> {
  const type = params.type ?? "";
  if (!EDITABLE.includes(type)) throw redirect("/workshop");
  const from = new URL(request.url).searchParams.get("from");
  const options = await lists();
  if (from) {
    // Dupliquer et adapter : on part d'une copie de l'entrée choisie.
    const { entry } = await api.workshop.get(SYSTEM_ID, from);
    return {
      mode: "create",
      type,
      name: `${localize(entry.name)} (copie)`,
      tags: entry.tags,
      data: entry.data,
      ...options,
    };
  }
  return { mode: "create", type, name: "", tags: [], data: blankData(type), ...options };
}

export async function editEntryLoader({ params }: LoaderFunctionArgs): Promise<Loaded> {
  const { entry } = await api.workshop.get(SYSTEM_ID, params.id ?? "");
  if (!entry.mine || !EDITABLE.includes(entry.type)) {
    throw redirect(`/workshop/entry/${encodeURIComponent(entry.id)}`);
  }
  return {
    mode: "edit",
    type: entry.type,
    id: entry.id,
    name: localize(entry.name),
    tags: entry.tags,
    data: entry.data,
    ...(await lists()),
  };
}

/** Entrées aux noms proches de celui saisi, contenu officiel compris. */
function useSimilar(type: string, name: string, exclude?: string) {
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
        key.split(" ").map((word) => api.workshop.list(SYSTEM_ID, { type, q: word, scope: "all" })),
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
  }, [type, key, exclude]);

  // Sans mot significatif, rien à proposer, quel que soit le dernier résultat.
  return key ? similar : [];
}

export function WorkshopEditor() {
  const loaded = useLoaderData<Loaded>();
  const navigate = useNavigate();
  const [name, setName] = useState(loaded.name);
  const [tags, setTags] = useState(loaded.tags.join(", "));
  const [data, setData] = useState(loaded.data);
  const [publish, setPublish] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const similar = useSimilar(loaded.type, loaded.mode === "create" ? name : "", loaded.id);

  const save = async () => {
    const problems = [
      ...(name.trim() ? [] : ["Donnez un nom."]),
      ...(loaded.type === "item" ? effectProblems((data as ItemData).effects as Effect[]) : []),
      ...(loaded.type === "spell" && !localize((data as SpellData).description).trim()
        ? ["Décrivez ce que fait le sort."]
        : []),
      ...(loaded.type === "race" ? featureProblems((data as RaceData).features) : []),
      ...(loaded.type === "subrace" ? featureProblems((data as SubraceData).features) : []),
      ...(loaded.type === "monster" ? monsterProblems(data as MonsterData) : []),
      ...(loaded.type === "subrace" && !(data as SubraceData).raceId
        ? ["Choisissez la race parente."]
        : []),
    ];
    setErrors(problems);
    if (problems.length > 0) return;

    const draft = {
      name: frenchText(name.trim()),
      data,
      tags: tags
        .split(",")
        .map((tag) => tag.trim())
        .filter(Boolean),
    };
    setBusy(true);
    try {
      const saved =
        loaded.mode === "edit" && loaded.id
          ? await api.workshop.update(SYSTEM_ID, loaded.id, draft)
          : await api.workshop.create(SYSTEM_ID, {
              ...draft,
              type: loaded.type,
              visibility: publish ? "published" : "private",
            });
      // Les fiches rechargeront le contenu pour voir la nouvelle entrée.
      invalidateContent(SYSTEM_ID);
      await navigate(`/workshop/entry/${encodeURIComponent(saved.id)}`);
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
        setErrors(["Le serveur ne répond pas. Réessayez plus tard."]);
      }
    } finally {
      setBusy(false);
    }
  };

  const fieldClass = "rounded-md border border-neutral-300 px-2 py-1 text-sm";

  return (
    <main className="mx-auto max-w-4xl p-6">
      <p className="mb-2 text-sm">
        <Link to="/workshop" className="text-neutral-500 hover:text-neutral-900">
          ← Workshop
        </Link>
      </p>
      <h1 className="mb-4 text-2xl font-bold">
        {loaded.mode === "edit"
          ? `Modifier : ${loaded.name}`
          : (NEW_TITLES[loaded.type] ?? "Nouveau contenu")}
      </h1>

      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[1fr_16rem]">
        <Card className="flex flex-col gap-3">
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium">Nom</span>
            <input
              aria-label="Nom"
              className={`${fieldClass} text-base`}
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium">Mots-clés</span>
            <input
              aria-label="Mots-clés"
              className={fieldClass}
              placeholder="eberron, maison, protection"
              value={tags}
              onChange={(event) => setTags(event.target.value)}
            />
          </label>
          <hr className="border-neutral-200" />
          {loaded.type === "spell" && (
            <SpellEditor data={data as SpellData} onChange={setData} classes={loaded.classes} />
          )}
          {loaded.type === "item" && <ItemEditor data={data as ItemData} onChange={setData} />}
          {loaded.type === "race" && <RaceEditor data={data as RaceData} onChange={setData} />}
          {loaded.type === "monster" && (
            <MonsterEditor data={data as MonsterData} onChange={setData} />
          )}
          {loaded.type === "subrace" && (
            <SubraceEditor data={data as SubraceData} onChange={setData} races={loaded.races} />
          )}
          <hr className="border-neutral-200" />
          {loaded.mode === "create" && (
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={publish}
                onChange={(event) => setPublish(event.target.checked)}
              />
              Publier tout de suite (sinon, l'entrée reste privée : vous seul la voyez)
            </label>
          )}
          {loaded.mode === "edit" && (
            <p className="text-xs text-neutral-500">
              L'enregistrement crée une nouvelle version. Les fiches qui utilisent l'ancienne la
              gardent, et proposent la mise à jour.
            </p>
          )}
          {errors.length > 0 && (
            <ul role="alert" className="text-sm text-red-700">
              {errors.map((message) => (
                <li key={message}>{message}</li>
              ))}
            </ul>
          )}
          <div className="flex gap-2">
            <Button variant="primary" onClick={save} disabled={busy}>
              {busy ? "Un instant…" : "Enregistrer"}
            </Button>
            <Button variant="ghost" onClick={() => navigate(-1)}>
              Fermer sans enregistrer
            </Button>
          </div>
        </Card>

        {loaded.mode === "create" && (
          <Card>
            <p className="mb-1 text-sm font-medium">Existe peut-être déjà</p>
            {similar.length === 0 ? (
              <p className="text-xs text-neutral-500">
                Les contenus aux noms proches apparaîtront ici pendant la saisie du nom.
              </p>
            ) : (
              <ul className="text-sm">
                {similar.map((entry) => (
                  <li key={entry.id} className="border-b border-neutral-100 py-1 last:border-b-0">
                    <Link
                      to={`/workshop/entry/${encodeURIComponent(entry.id)}`}
                      target="_blank"
                      className="underline"
                    >
                      {localize(entry.name)}
                    </Link>
                    <span className="block text-xs text-neutral-500">{authorLabel(entry)}</span>
                    <Link
                      to={`/workshop/new/${entry.type}?from=${encodeURIComponent(entry.id)}`}
                      reloadDocument
                      className="text-xs text-neutral-600 hover:text-neutral-900"
                    >
                      Dupliquer et adapter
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
