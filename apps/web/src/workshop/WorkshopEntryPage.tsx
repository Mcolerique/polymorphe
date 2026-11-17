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
import { CATEGORY_NAMES, DAMAGE_TYPES, humanize, localize, WEAPON_PROPERTIES } from "../i18n.ts";
import { useSessionUser } from "../session.tsx";
import { Button, Card, Select } from "../ui.tsx";
import type { ItemData, SpellData } from "./editors.tsx";
import { authorLabel, SYSTEM_ID, TYPE_NAMES, VISIBILITY_NAMES } from "./labels.ts";
import { BONUS_TARGETS, CONDITIONS } from "./EffectsEditor.tsx";

export async function entryLoader({ params, request }: LoaderFunctionArgs) {
  const revision = Number(new URL(request.url).searchParams.get("revision")) || undefined;
  return api.workshop.get(SYSTEM_ID, params.id ?? "", revision);
}

/** Résumé lisible d'un objet. */
function ItemDetails({ data }: { data: ItemData }) {
  const lines: string[] = [];
  if (data.kind === "weapon") {
    lines.push(
      `${CATEGORY_NAMES[data.category] ?? data.category}${data.ranged ? ", à distance" : ""}`,
      data.damage
        ? `Dégâts : ${data.damage.dice} ${DAMAGE_TYPES[data.damage.type] ?? data.damage.type}`
        : "Pas de dégâts",
    );
    if (data.properties.length > 0) {
      lines.push(
        `Propriétés : ${data.properties.map((property) => WEAPON_PROPERTIES[property] ?? property).join(", ")}`,
      );
    }
    if (data.magicBonus) lines.push(`Bonus magique : +${data.magicBonus}`);
  }
  if (data.kind === "armor") {
    lines.push(
      `${CATEGORY_NAMES[data.category] ?? data.category}, CA ${data.ac}${
        data.dexCap === undefined
          ? " + Dextérité"
          : data.dexCap > 0
            ? ` + Dextérité (${data.dexCap} max)`
            : ""
      }`,
    );
  }
  if (data.kind === "shield") lines.push(`Bouclier : +${data.ac} à la CA`);
  lines.push(`Poids : ${Math.round(data.weight * 0.5 * 10) / 10} kg`);
  if (data.requiresAttunement) lines.push("Demande une harmonisation");
  if (data.container) lines.push("Contenant");
  const target = (value: string) =>
    BONUS_TARGETS.find((option) => option.value === value)?.label ?? value;
  return (
    <>
      <ul className="text-sm">
        {lines.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
      {data.effects.length > 0 && (
        <>
          <p className="mt-3 text-sm font-medium">Effets</p>
          <ul className="text-sm">
            {data.effects.map((effect, index) => (
              <li key={index}>
                {effect.type === "bonus" && `Bonus ${effect.value} : ${target(effect.target)}`}
                {effect.type === "base" && `Base ${effect.value} : ${target(effect.target)}`}
                {effect.type === "proficiency" &&
                  `Maîtrise : ${humanize(effect.target.split(":")[1] ?? "")}`}
                {effect.type === "grant" && `${humanize(effect.kind)} : ${humanize(effect.value)}`}
                {effect.type === "resource" &&
                  `Ressource : ${localize(effect.name)} (${effect.max})`}
                {effect.type === "flag" && `Mécanique : ${effect.id}`}
                {"when" in effect && effect.when && (
                  <span className="text-neutral-500">
                    {" "}
                    ·{" "}
                    {CONDITIONS.find((option) => option.value === effect.when)?.label ??
                      effect.when}
                  </span>
                )}
              </li>
            ))}
          </ul>
        </>
      )}
      {data.description && (
        <p className="mt-3 text-sm whitespace-pre-line text-neutral-700">
          {localize(data.description)}
        </p>
      )}
    </>
  );
}

/** Résumé lisible d'un sort. */
function SpellDetails({ data }: { data: SpellData }) {
  return (
    <>
      <p className="text-sm text-neutral-600">
        {data.level === 0 ? "Sort mineur" : `Niveau ${data.level}`} · {humanize(data.school)}
        {data.concentration && " · concentration"}
        {data.ritual && " · rituel"}
      </p>
      <p className="text-sm">
        {localize(data.castingTime)} · {localize(data.range)} · {localize(data.duration)} ·{" "}
        {data.components.join(", ")}
        {data.material && ` (${localize(data.material)})`}
      </p>
      <p className="mt-3 text-sm whitespace-pre-line text-neutral-700">
        {localize(data.description)}
      </p>
      {data.higherLevels && (
        <p className="mt-2 text-sm whitespace-pre-line text-neutral-700">
          {localize(data.higherLevels)}
        </p>
      )}
    </>
  );
}

export function WorkshopEntryPage() {
  const { entry, revisions } = useLoaderData<typeof entryLoader>();
  const user = useSessionUser();
  const navigate = useNavigate();
  const revalidator = useRevalidator();
  const editable = entry.type === "item" || entry.type === "spell";
  const canArchive = entry.visibility !== "system" && (entry.mine || user.role === "admin");

  /** Applique une action puis recharge la page et le contenu des fiches. */
  const act = async (action: () => Promise<void>) => {
    await action();
    invalidateContent(SYSTEM_ID);
    await revalidator.revalidate();
  };

  return (
    <main className="mx-auto max-w-3xl p-6">
      <p className="mb-2 text-sm">
        <Link to="/workshop" className="text-neutral-500 hover:text-neutral-900">
          ← Workshop
        </Link>
      </p>
      <Card>
        <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold">{localize(entry.name)}</h1>
            <p className="text-sm text-neutral-500">
              {TYPE_NAMES[entry.type] ?? entry.type} · {authorLabel(entry)} ·{" "}
              {VISIBILITY_NAMES[entry.visibility]}
              {entry.archived && " · archivé"}
            </p>
            {entry.tags.length > 0 && (
              <p className="mt-1 flex flex-wrap gap-1">
                {entry.tags.map((tag) => (
                  <span
                    key={tag}
                    className="rounded bg-neutral-100 px-1.5 py-0.5 text-xs text-neutral-600"
                  >
                    {tag}
                  </span>
                ))}
              </p>
            )}
          </div>
          {revisions.length > 1 && (
            <Select
              aria-label="Version affichée"
              value={String(entry.revision)}
              onChange={(revision) =>
                navigate(`/workshop/entry/${encodeURIComponent(entry.id)}?revision=${revision}`)
              }
              options={revisions.map(({ revision, createdAt }) => ({
                value: String(revision),
                label: `Version ${revision} du ${new Date(createdAt).toLocaleDateString("fr-FR")}${
                  revision === entry.currentRevision ? " (actuelle)" : ""
                }`,
              }))}
            />
          )}
        </div>

        {entry.type === "item" && <ItemDetails data={entry.data as ItemData} />}
        {entry.type === "spell" && <SpellDetails data={entry.data as SpellData} />}

        <div className="mt-4 flex flex-wrap gap-2 border-t border-neutral-200 pt-3">
          {entry.mine && editable && (
            <Button
              variant="primary"
              onClick={() => navigate(`/workshop/entry/${encodeURIComponent(entry.id)}/edit`)}
            >
              Modifier
            </Button>
          )}
          {entry.mine && (
            <Button
              onClick={() =>
                act(() =>
                  api.workshop.setVisibility(
                    SYSTEM_ID,
                    entry.id,
                    entry.visibility === "published" ? "private" : "published",
                  ),
                )
              }
            >
              {entry.visibility === "published" ? "Repasser en privé" : "Publier"}
            </Button>
          )}
          {editable && (
            <Button
              onClick={() =>
                navigate(`/workshop/new/${entry.type}?from=${encodeURIComponent(entry.id)}`)
              }
            >
              Dupliquer et adapter
            </Button>
          )}
          {canArchive && (
            <Button
              variant="ghost"
              onClick={() =>
                act(() => api.workshop.setArchived(SYSTEM_ID, entry.id, !entry.archived))
              }
            >
              {entry.archived ? "Restaurer" : "Archiver"}
            </Button>
          )}
        </div>
        {entry.visibility === "published" && entry.mine && (
          <p className="mt-2 text-xs text-neutral-500">
            Repasser en privé n'enlève rien aux fiches qui l'utilisent déjà.
          </p>
        )}
      </Card>
    </main>
  );
}
