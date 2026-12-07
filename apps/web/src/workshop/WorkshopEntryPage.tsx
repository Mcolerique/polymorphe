/**
 * Page d'une entrée du workshop : son contenu, ses versions, et les actions
 * de son auteur (modifier, publier, archiver).
 */
import {
  Link,
  useLoaderData,
  useNavigate,
  useRevalidator,
  type LoaderFunctionArgs,
} from "react-router";
import { api } from "../api.ts";
import { invalidateContent } from "../content.ts";
import { localize } from "../i18n.ts";
import { useSessionUser } from "../session.tsx";
import { findWorkshopSystem, systemFromParams } from "../systems/index.ts";
import { Button, Card, Select } from "../ui.tsx";
import { isEditable } from "./WorkshopEditor.tsx";
import { authorLabel, VISIBILITY_NAMES } from "./labels.ts";
import { LOCALE, t } from "../translate.ts";

export async function entryLoader({ params, request }: LoaderFunctionArgs) {
  const system = systemFromParams(params);
  const revision = Number(new URL(request.url).searchParams.get("revision")) || undefined;
  const loaded = await api.workshop.get(system.id, params.id ?? "", revision);
  return { ...loaded, systemId: system.id };
}

export function WorkshopEntryPage() {
  const { entry, revisions, systemId } = useLoaderData<typeof entryLoader>();
  const system = findWorkshopSystem(systemId)!;
  const { workshop } = system;
  const base = `/workshop/${system.id}`;
  const entryPath = `${base}/entry/${encodeURIComponent(entry.id)}`;
  const user = useSessionUser();
  const navigate = useNavigate();
  const revalidator = useRevalidator();
  const editable = isEditable(system.id, entry.type);
  const image = (entry.data as { image?: string }).image;
  const canArchive = entry.visibility !== "system" && (entry.mine || user.role === "admin");

  /** Applique une action puis recharge la page et le contenu des fiches. */
  const act = async (action: () => Promise<void>) => {
    await action();
    invalidateContent(system.id);
    await revalidator.revalidate();
  };

  return (
    <main className="mx-auto max-w-3xl p-6">
      <p className="mb-2 text-sm">
        <Link to={base} className="text-muted hover:text-ink">
          {t("← Workshop")}
        </Link>
      </p>
      <Card>
        <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
          {image && (
            <img
              src={image}
              alt={t("Image de {0}", [localize(entry.name)])}
              className="h-32 w-32 shrink-0 rounded-card border border-line object-cover"
            />
          )}
          <div className="min-w-0 flex-1">
            <h1 className="text-2xl font-bold">{localize(entry.name)}</h1>
            <p className="text-sm text-muted">
              {workshop.typeNames[entry.type] ?? entry.type} ·{" "}
              {authorLabel(entry, workshop.officialLabel)} · {VISIBILITY_NAMES[entry.visibility]}
              {entry.archived && t(" · archivé")}
            </p>
            {entry.tags.length > 0 && (
              <p className="mt-1 flex flex-wrap gap-1">
                {entry.tags.map((tag) => (
                  <span
                    key={tag}
                    className="rounded bg-surface-2 px-1.5 py-0.5 text-xs text-ink-soft"
                  >
                    {tag}
                  </span>
                ))}
              </p>
            )}
          </div>
          {revisions.length > 1 && (
            <Select
              aria-label={t("Version affichée")}
              value={String(entry.revision)}
              onChange={(revision) => navigate(`${entryPath}?revision=${revision}`)}
              options={revisions.map(({ revision, createdAt }) => ({
                value: String(revision),
                label: t("Version {0} du {1}{2}", [
                  revision,
                  new Date(createdAt).toLocaleDateString(LOCALE),
                  revision === entry.currentRevision ? t(" (actuelle)") : "",
                ]),
              }))}
            />
          )}
        </div>

        <workshop.Details entry={entry} />

        <div className="mt-4 flex flex-wrap gap-2 border-t border-line pt-3">
          {entry.mine && editable && (
            <Button variant="primary" onClick={() => navigate(`${entryPath}/edit`)}>
              {t("Modifier")}
            </Button>
          )}
          {entry.mine && (
            <Button
              onClick={() =>
                act(() =>
                  api.workshop.setVisibility(
                    system.id,
                    entry.id,
                    entry.visibility === "published" ? "private" : "published",
                  ),
                )
              }
            >
              {entry.visibility === "published" ? t("Repasser en privé") : t("Publier")}
            </Button>
          )}
          {editable && (
            <Button
              onClick={() =>
                navigate(`${base}/new/${entry.type}?from=${encodeURIComponent(entry.id)}`)
              }
            >
              {t("Dupliquer et adapter")}
            </Button>
          )}
          {canArchive && (
            <Button
              variant="ghost"
              onClick={() =>
                act(() => api.workshop.setArchived(system.id, entry.id, !entry.archived))
              }
            >
              {entry.archived ? t("Restaurer") : t("Archiver")}
            </Button>
          )}
        </div>
        {entry.visibility === "published" && entry.mine && (
          <p className="mt-2 text-xs text-muted">
            {t("Repasser en privé n'enlève rien aux fiches qui l'utilisent déjà.")}
          </p>
        )}
      </Card>
    </main>
  );
}
