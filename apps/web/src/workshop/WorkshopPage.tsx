/**
 * Page d'accueil du workshop : le contenu partagé par les joueurs, et le sien.
 */
import { useEffect, useState } from "react";
import { Link, redirect, useParams, useSearchParams } from "react-router";
import { api, type WorkshopSummary } from "../api.ts";
import { localize } from "../i18n.ts";
import { Card, cx, Select } from "../ui.tsx";
import { findWorkshopSystem, systemFromParams, WORKSHOP_SYSTEMS } from "../systems/index.ts";
import { authorLabel, VISIBILITY_NAMES } from "./labels.ts";
import { t } from "../translate.ts";

/** Clé du navigateur qui retient le dernier système ouvert dans le workshop. */
const LAST_SYSTEM_KEY = "polymorphe.workshop.system";

/** `/workshop` : renvoie vers le dernier système ouvert, ou le premier. */
export function workshopIndexLoader() {
  let last: string | null = null;
  try {
    last = localStorage.getItem(LAST_SYSTEM_KEY);
  } catch {
    // Stockage indisponible (navigation privée) : on prend le premier système.
  }
  const system = (last && findWorkshopSystem(last)) || WORKSHOP_SYSTEMS[0]!;
  return redirect(`/workshop/${system.id}`);
}

/** Vérifie que le système de l'adresse existe avant d'afficher la page. */
export function workshopLoader({ params }: { params: { systemId?: string } }) {
  const system = systemFromParams(params);
  try {
    localStorage.setItem(LAST_SYSTEM_KEY, system.id);
  } catch {
    // Sans stockage, on reviendra simplement au premier système.
  }
  return null;
}

const SCOPES = [
  { value: "community", label: t("Communauté") },
  { value: "mine", label: t("Mes créations") },
  { value: "archived", label: t("Archives") },
  { value: "all", label: t("Tout, contenu officiel compris") },
] as const;

export function WorkshopPage() {
  const system = systemFromParams(useParams());
  const workshop = system.workshop;
  // Les filtres vivent dans l'adresse : on peut y revenir avec « précédent ».
  const [params, setParams] = useSearchParams();
  const scope = params.get("scope") ?? "community";
  const type = params.get("type") ?? "";
  const [query, setQuery] = useState(params.get("q") ?? "");
  const [result, setResult] = useState<{ entries: WorkshopSummary[]; total: number }>();
  const [failed, setFailed] = useState(false);

  // Recherche, relancée un instant après la dernière frappe.
  useEffect(() => {
    const timer = setTimeout(() => {
      api.workshop
        .list(system.id, {
          type: type || undefined,
          q: query.trim() || undefined,
          scope: scope === "archived" ? "mine" : (scope as "community" | "mine" | "all"),
          archived: scope === "archived",
        })
        .then((next) => {
          setResult(next);
          setFailed(false);
        })
        .catch(() => setFailed(true));
    }, 250);
    return () => clearTimeout(timer);
  }, [system.id, scope, type, query]);

  const setParam = (key: string, value: string) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: true });
  };

  return (
    <main className="mx-auto max-w-4xl p-6">
      <header className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">
            {t("Workshop")} <span className="font-normal text-neutral-500">· {system.name}</span>
          </h1>
          <p className="text-sm text-neutral-500">
            {t(
              "Le contenu créé par les joueurs, utilisable dans toutes les fiches une fois publié.",
            )}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            to={`/workshop/${system.id}/import`}
            className="rounded-md border border-neutral-300 bg-white px-3 py-1 text-sm hover:bg-neutral-100"
          >
            {t("Importer un pack")}
          </Link>
          {workshop.types.map(({ type, createLabel: label }) => (
            <Link
              key={type}
              to={`/workshop/${system.id}/new/${type}`}
              className="rounded-md bg-neutral-900 px-3 py-1 text-sm text-white hover:bg-neutral-700"
            >
              {label}
            </Link>
          ))}
        </div>
      </header>

      {WORKSHOP_SYSTEMS.length > 1 && (
        <nav
          aria-label={t("Système de jeu")}
          className="mb-3 flex gap-1 border-b border-neutral-200"
        >
          {WORKSHOP_SYSTEMS.map((candidate) => (
            <Link
              key={candidate.id}
              to={`/workshop/${candidate.id}`}
              aria-current={candidate.id === system.id ? "page" : undefined}
              className={cx(
                "-mb-px border-b-2 px-3 py-1.5 text-sm",
                candidate.id === system.id
                  ? "border-neutral-900 font-semibold"
                  : "border-transparent text-neutral-500 hover:text-neutral-900",
              )}
            >
              {candidate.name}
            </Link>
          ))}
        </nav>
      )}

      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div role="tablist" className="flex rounded-md border border-neutral-300 bg-white text-sm">
          {SCOPES.map((option) => (
            <button
              key={option.value}
              type="button"
              role="tab"
              aria-selected={scope === option.value}
              onClick={() => setParam("scope", option.value === "community" ? "" : option.value)}
              className={cx(
                "px-3 py-1",
                scope === option.value ? "bg-neutral-900 text-white" : "hover:bg-neutral-100",
              )}
            >
              {option.label}
            </button>
          ))}
        </div>
        <Select
          aria-label={t("Type de contenu")}
          placeholder={t("Tous les types")}
          value={type}
          onChange={(value) => setParam("type", value)}
          options={workshop.types.map(({ type, plural }) => ({ value: type, label: plural }))}
        />
        <input
          type="search"
          aria-label={t("Rechercher dans le workshop")}
          placeholder={t("Rechercher par nom ou mot-clé")}
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setParam("q", event.target.value);
          }}
          className="min-w-48 flex-1 rounded-md border border-neutral-300 px-2 py-1 text-sm"
        />
      </div>

      {failed && (
        <p className="text-sm text-red-700">
          {t("Le workshop ne répond pas. Réessayez plus tard.")}
        </p>
      )}
      {result && result.entries.length === 0 && (
        <Card className="text-center text-sm text-neutral-500">
          {scope === "mine"
            ? t("Vous n'avez encore rien créé.")
            : scope === "archived"
              ? t("Aucune de vos créations n'est archivée.")
              : query.trim()
                ? t("Rien ne correspond à cette recherche.")
                : t("Personne n'a encore rien publié. Soyez le premier !")}
        </Card>
      )}
      {result && result.entries.length > 0 && (
        <Card className="p-0">
          <ul>
            {result.entries.map((entry) => (
              <li key={entry.id} className="border-b border-neutral-100 last:border-b-0">
                <Link
                  to={`/workshop/${system.id}/entry/${encodeURIComponent(entry.id)}`}
                  className="flex flex-wrap items-center gap-2 px-3 py-2 hover:bg-neutral-50"
                >
                  <span className="min-w-40 flex-1 font-medium">{localize(entry.name)}</span>
                  <span className="text-xs text-neutral-500">
                    {workshop.typeNames[entry.type] ?? entry.type}
                  </span>
                  <span className="text-xs text-neutral-500">
                    {authorLabel(entry, workshop.officialLabel)}
                  </span>
                  <span
                    className={cx(
                      "rounded px-1.5 py-0.5 text-xs",
                      entry.visibility === "private"
                        ? "bg-neutral-100 text-neutral-600"
                        : "bg-green-50 text-green-800",
                    )}
                  >
                    {VISIBILITY_NAMES[entry.visibility]}
                  </span>
                  <span className="text-xs text-neutral-400">v{entry.currentRevision}</span>
                </Link>
              </li>
            ))}
          </ul>
          {result.total > result.entries.length && (
            <p className="px-3 py-2 text-xs text-neutral-500">
              {result.total} {t("résultats : précisez la recherche pour voir les autres.")}
            </p>
          )}
        </Card>
      )}
    </main>
  );
}
