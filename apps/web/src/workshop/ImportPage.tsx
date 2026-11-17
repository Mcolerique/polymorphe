/**
 * Import d'un pack : un ou plusieurs fichiers JSON d'entrées, saisis à part
 * (par exemple des tables recopiées depuis un livre, gardées hors du dépôt).
 *
 * Les fichiers sont lus dans le navigateur, puis une simulation montre ce que
 * l'import va faire (créer, mettre à jour, ne rien changer) et les erreurs à
 * corriger. Rien n'est écrit avant la confirmation.
 */
import { useState } from "react";
import { Link, useParams } from "react-router";
import { api, ApiError, type ImportReport, type WorkshopDraft } from "../api.ts";
import { invalidateContent } from "../content.ts";
import { systemFromParams } from "../systems/index.ts";
import { Button, Card, cx, Select } from "../ui.tsx";

type PackEntry = WorkshopDraft & { type: string };

/** Un fichier lu : ses entrées, ou la raison pour laquelle il est refusé. */
type LoadedFile = { name: string; entries: PackEntry[]; error?: string };

const STATUS_NAMES: Record<ImportReport[number]["status"], string> = {
  created: "À créer",
  updated: "À mettre à jour",
  unchanged: "Inchangée",
  invalid: "Erreur",
};

/**
 * Lit un fichier de pack. Deux formes sont acceptées : une liste d'entrées,
 * ou `{ "system": "cpr", "entries": [...] }`.
 */
async function readPack(file: File, systemId: string): Promise<LoadedFile> {
  try {
    const parsed: unknown = JSON.parse(await file.text());
    const pack = Array.isArray(parsed) ? { entries: parsed } : (parsed as Record<string, unknown>);
    if (pack.system !== undefined && pack.system !== systemId) {
      return { name: file.name, entries: [], error: `pack prévu pour « ${String(pack.system)} »` };
    }
    if (!Array.isArray(pack.entries)) {
      return { name: file.name, entries: [], error: "aucune liste d'entrées (« entries »)" };
    }
    // Le nom peut s'écrire simplement en texte : il vaut alors en français et en anglais.
    const entries = (pack.entries as Record<string, unknown>[]).map((entry) => ({
      type: String(entry.type ?? ""),
      name: typeof entry.name === "string" ? { en: entry.name, fr: entry.name } : entry.name,
      data: entry.data,
      tags: Array.isArray(entry.tags) ? entry.tags : [],
    })) as PackEntry[];
    return { name: file.name, entries };
  } catch {
    return { name: file.name, entries: [], error: "JSON illisible" };
  }
}

export function ImportPage() {
  const system = systemFromParams(useParams());
  const { workshop } = system;
  const [files, setFiles] = useState<LoadedFile[]>([]);
  const [visibility, setVisibility] = useState<"published" | "private">("published");
  const [report, setReport] = useState<{ ok: boolean; items: ImportReport }>();
  const [done, setDone] = useState<ImportReport>();
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string>();
  // Un fichier est glissé au-dessus de la zone de dépôt.
  const [dragging, setDragging] = useState(false);

  const entries = files.flatMap((file) => file.entries);

  /** Envoie le pack, en simulation ou pour de bon. */
  const send = async (dryRun: boolean, pack: PackEntry[] = entries) => {
    setBusy(true);
    setFailure(undefined);
    try {
      const result = await api.workshop.import(system.id, { entries: pack, visibility, dryRun });
      if (dryRun || !result.ok) setReport({ ok: result.ok, items: result.report });
      else {
        setDone(result.report);
        setReport(undefined);
        setFiles([]);
        // Les fiches rechargeront le contenu pour voir les nouvelles entrées.
        invalidateContent(system.id);
      }
    } catch (cause) {
      setFailure(
        cause instanceof ApiError
          ? cause.message
          : "Le serveur ne répond pas. Réessayez plus tard.",
      );
    } finally {
      setBusy(false);
    }
  };

  const choose = async (list: FileList | null) => {
    setDone(undefined);
    setReport(undefined);
    const loaded = await Promise.all([...(list ?? [])].map((file) => readPack(file, system.id)));
    setFiles(loaded);
    const all = loaded.flatMap((file) => file.entries);
    if (all.length > 0 && loaded.every((file) => !file.error)) await send(true, all);
  };

  const count = (items: ImportReport, status: ImportReport[number]["status"]) =>
    items.filter((item) => item.status === status).length;
  const pending =
    report && report.ok && count(report.items, "created") + count(report.items, "updated");

  return (
    <main className="mx-auto max-w-4xl p-6">
      <p className="mb-2 text-sm">
        <Link to={`/workshop/${system.id}`} className="text-neutral-500 hover:text-neutral-900">
          ← Workshop
        </Link>
      </p>
      <h1 className="mb-1 text-2xl font-bold">
        Importer un pack <span className="font-normal text-neutral-500">· {system.name}</span>
      </h1>
      <p className="mb-4 text-sm text-neutral-600">
        Un pack est un fichier JSON d'entrées, que vous gardez sur votre ordinateur. Les entrées
        importées vous appartiennent. Réimporter un pack corrigé met à jour les entrées de même type
        et de même nom au lieu de les dupliquer.
      </p>

      <Card className="flex flex-col gap-3">
        {/*
          Zone de dépôt : toute la zone est cliquable (c'est le libellé du champ
          fichier, caché) et accepte aussi les fichiers glissés dessus.
        */}
        <label
          onDragOver={(event) => {
            event.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(event) => {
            event.preventDefault();
            setDragging(false);
            void choose(event.dataTransfer.files);
          }}
          className={cx(
            "flex cursor-pointer flex-col items-center gap-1 rounded-xl border-2 border-dashed px-4 py-8 text-center transition-colors",
            "focus-within:border-neutral-900 hover:border-neutral-500 hover:bg-neutral-50",
            dragging ? "border-neutral-900 bg-neutral-100" : "border-neutral-300",
          )}
        >
          <span aria-hidden className="text-3xl text-neutral-400">
            ⇪
          </span>
          <span className="font-medium">
            {dragging ? "Déposez les fichiers ici" : "Cliquez pour choisir les fichiers du pack"}
          </span>
          <span className="text-sm text-neutral-500">
            ou glissez-les ici · fichiers .json, plusieurs à la fois si besoin
          </span>
          <input
            type="file"
            accept=".json,application/json"
            multiple
            aria-label="Fichiers du pack"
            className="sr-only"
            onChange={(event) => {
              void choose(event.target.files);
              // Rechoisir le même fichier (corrigé entre-temps) doit relancer la lecture.
              event.target.value = "";
            }}
          />
        </label>
        {files.length > 0 && (
          <ul className="text-sm">
            {files.map((file) => (
              <li key={file.name} className={cx(file.error && "text-red-700")}>
                {file.name} :{" "}
                {file.error ?? `${file.entries.length} entrée${file.entries.length > 1 ? "s" : ""}`}
              </li>
            ))}
          </ul>
        )}
        <label className="flex items-center gap-2 text-sm">
          Nouvelles entrées
          <Select
            aria-label="Visibilité des nouvelles entrées"
            value={visibility}
            onChange={(value) => setVisibility(value as "published" | "private")}
            options={[
              { value: "published", label: "publiées (tout le monde les voit)" },
              { value: "private", label: "privées (vous seul)" },
            ]}
          />
        </label>
        <details className="text-sm">
          <summary className="cursor-pointer text-neutral-600">Format d'un pack</summary>
          <p className="mt-1 text-neutral-600">
            Types acceptés : {workshop.types.map((option) => option.type).join(", ")}. Les champs de
            « data » sont ceux de l'éditeur ; le plus simple est de créer une entrée dans le
            workshop puis de recopier sa forme. Le nom peut s'écrire en texte simple.
          </p>
          <pre className="mt-1 overflow-x-auto rounded bg-neutral-100 p-2 text-xs">
            {JSON.stringify(
              {
                system: system.id,
                entries: [
                  { type: workshop.types[0]?.type, name: "Exemple", tags: ["pack"], data: {} },
                ],
              },
              null,
              2,
            )}
          </pre>
        </details>
        {failure && <p className="text-sm text-red-700">{failure}</p>}
      </Card>

      {report && (
        <Card className="mt-4">
          <p className="mb-2 text-sm">
            {report.ok
              ? `${count(report.items, "created")} à créer, ${count(report.items, "updated")} à mettre à jour, ${count(report.items, "unchanged")} inchangée(s).`
              : `${count(report.items, "invalid")} entrée(s) à corriger : rien ne sera importé tant qu'il reste des erreurs.`}
          </p>
          <ul className="max-h-96 overflow-y-auto text-sm">
            {report.items.map((item) => (
              <li key={item.index} className="border-t border-neutral-100 py-1 first:border-t-0">
                <span className="flex flex-wrap items-center gap-2">
                  <span className="font-medium">{item.name || `Entrée n° ${item.index + 1}`}</span>
                  <span className="text-xs text-neutral-500">
                    {workshop.typeNames[item.type] ?? item.type}
                  </span>
                  <span
                    className={cx(
                      "ml-auto rounded px-1.5 py-0.5 text-xs",
                      item.status === "invalid" && "bg-red-50 text-red-800",
                      item.status === "created" && "bg-green-50 text-green-800",
                      item.status === "updated" && "bg-blue-50 text-blue-800",
                      item.status === "unchanged" && "bg-neutral-100 text-neutral-600",
                    )}
                  >
                    {STATUS_NAMES[item.status]}
                  </span>
                </span>
                {item.issues && (
                  <ul className="ml-4 text-xs text-red-700">
                    {item.issues.map((issue, index) => (
                      <li key={index}>
                        {issue.path.length > 0 && `${issue.path.join(" › ")} : `}
                        {issue.message}
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            ))}
          </ul>
          <div className="mt-3 flex gap-2">
            <Button variant="primary" disabled={!pending || busy} onClick={() => void send(false)}>
              {busy ? "Un instant…" : "Importer"}
            </Button>
            <Button variant="ghost" disabled={busy} onClick={() => void send(true)}>
              Relancer la vérification
            </Button>
          </div>
        </Card>
      )}

      {done && (
        <Card className="mt-4 text-sm">
          <p className="text-green-800">
            Import terminé : {count(done, "created")} créée(s), {count(done, "updated")} mise(s) à
            jour, {count(done, "unchanged")} inchangée(s).
          </p>
          <Link to={`/workshop/${system.id}?scope=mine`} className="underline">
            Voir mes créations
          </Link>
        </Card>
      )}
    </main>
  );
}
