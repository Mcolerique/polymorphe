/**
 * Bloc de statistiques d'un PNJ de campagne, pour son MJ :
 *
 * - `/campaigns/:id/npcs/new` : un PNJ saisi pour la campagne, sans modèle
 *   (un ou plusieurs exemplaires numérotés) ;
 * - `/campaigns/:id/npcs/:npcId/edit` : le bloc d'un PNJ en jeu. Seul ce PNJ
 *   change : ni son modèle du workshop, ni les autres exemplaires.
 *
 * Le formulaire est celui des modèles du workshop, image comprise.
 */
import { useState } from "react";
import { Link, redirect, useLoaderData, useNavigate, type LoaderFunctionArgs } from "react-router";
import { api, ApiError } from "../api.ts";
import { Portrait } from "../sheet/Portrait.tsx";
import { findSystem } from "../systems/index.ts";
import { useSystemTheme } from "../theme/theme.ts";
import { t } from "../translate.ts";
import { Button, Card } from "../ui.tsx";

export async function npcEditLoader({ params }: LoaderFunctionArgs) {
  const id = params.id ?? "";
  const { campaign } = await api.campaigns.get(id);
  const system = findSystem(campaign.systemId);
  const back = `/campaigns/${id}`;
  // Seul le MJ d'un jeu à PNJ arrive ici.
  if (!campaign.gm || !system?.npcs || !system.workshop) throw redirect(back);
  const options = await system.workshop.loadOptions();
  if (!params.npcId) {
    return {
      campaign,
      npcId: null,
      name: "",
      data: system.workshop.blank(system.npcs.type),
      options,
    };
  }
  const npc = (await api.campaigns.npcs(id)).find((other) => other.id === params.npcId);
  if (!npc) throw redirect(back);
  return { campaign, npcId: npc.id, name: npc.name, data: npc.data, options };
}

export function NpcEditPage() {
  const loaded = useLoaderData<typeof npcEditLoader>();
  const { campaign } = loaded;
  const system = findSystem(campaign.systemId)!;
  const workshop = system.workshop!;
  const type = system.npcs!.type;
  const navigate = useNavigate();
  const back = `/campaigns/${campaign.id}`;
  const [name, setName] = useState(loaded.name);
  const [data, setData] = useState(loaded.data);
  const [count, setCount] = useState(1);
  const [errors, setErrors] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  useSystemTheme(campaign.systemId);

  const image = (data as { image?: string }).image;
  const setImage = (value: string) => {
    const next = { ...(data as { image?: string }) };
    if (value) next.image = value;
    else delete next.image;
    setData(next);
  };

  const save = async () => {
    const problems = [
      ...(name.trim() ? [] : [t("Donnez un nom.")]),
      ...workshop.problems(type, data),
    ];
    setErrors(problems);
    if (problems.length > 0) return;
    const normalized = workshop.normalize?.(type, data) ?? data;
    setBusy(true);
    try {
      if (loaded.npcId) {
        await api.campaigns.updateNpc(campaign.id, loaded.npcId, {
          name: name.trim(),
          data: normalized,
        });
      } else {
        await api.campaigns.addNpcs(campaign.id, { name: name.trim(), data: normalized, count });
      }
      await navigate(back);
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

  const fieldClass =
    "rounded-field border border-line-strong bg-surface px-2 py-1 focus:border-focus focus:outline-none";

  return (
    <main className="mx-auto max-w-3xl p-4 md:p-6">
      <Link to={back} className="text-sm text-muted hover:text-ink">
        {t("← {0}", [campaign.name])}
      </Link>
      <h1 className="mt-2 mb-4 text-2xl font-bold">
        {loaded.npcId ? t("Modifier : {0}", [loaded.name]) : t("Nouveau PNJ de campagne")}
      </h1>
      <Card className="flex flex-col gap-3">
        {loaded.npcId && (
          <p className="text-xs text-muted">
            {t(
              "Seul ce PNJ change : son modèle du workshop et les autres exemplaires restent tels quels.",
            )}
          </p>
        )}
        <div className="flex flex-wrap items-end gap-2">
          <label className="flex min-w-48 flex-1 flex-col gap-1 text-sm">
            <span className="font-medium">{t("Nom")}</span>
            <input
              aria-label={t("Nom")}
              className={`${fieldClass} text-base`}
              value={name}
              onChange={(event) => setName(event.target.value)}
              maxLength={80}
            />
          </label>
          {!loaded.npcId && (
            <label className="flex flex-col gap-1 text-sm">
              <span className="font-medium">{t("Exemplaires")}</span>
              <input
                type="number"
                min={1}
                max={20}
                value={count}
                onChange={(event) =>
                  setCount(Math.min(20, Math.max(1, Number.parseInt(event.target.value, 10) || 1)))
                }
                className={`${fieldClass} w-20 text-right tabular-nums`}
              />
            </label>
          )}
        </div>
        <div className="flex flex-col gap-1 text-sm">
          <span className="font-medium">{t("Image (facultative)")}</span>
          <Portrait value={image} name={name} onChange={setImage} size="lg" />
        </div>
        <hr className="border-line" />
        <workshop.Editor type={type} data={data} onChange={setData} options={loaded.options} />
        <hr className="border-line" />
        {errors.length > 0 && (
          <ul role="alert" className="text-sm text-danger">
            {errors.map((message) => (
              <li key={message}>{message}</li>
            ))}
          </ul>
        )}
        <div className="flex gap-2">
          <Button variant="primary" onClick={() => void save()} disabled={busy}>
            {busy ? t("Un instant…") : t("Enregistrer")}
          </Button>
          <Button variant="ghost" onClick={() => void navigate(back)}>
            {t("Fermer sans enregistrer")}
          </Button>
        </div>
      </Card>
    </main>
  );
}
