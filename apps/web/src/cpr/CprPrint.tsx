/**
 * Fiche Cyberpunk RED à imprimer, à l'italienne et organisée comme la
 * feuille de personnage officielle :
 *
 * - Page 1 : identité et rôle, valeurs vitales, colonne des CARAC, toutes les
 *   compétences par catégorie (niveau, CARAC, base), armures et armes.
 * - Page 2 : parcours de vie, points d'amélioration, équipement et argent,
 *   description et notes.
 * - Page 3 : cybermatériel, une table par catégorie.
 */
import { useMemo, type ReactNode } from "react";
import { createContentPack } from "@polymorphe/core";
import {
  cpr,
  CYBERWARE_CATEGORIES,
  SKILL_CATEGORIES,
  skillRule,
  STATS,
  type CprCharacter,
  type CprContentEntry,
} from "@polymorphe/cpr";
import type { StoredCharacter } from "../api.ts";
import { localize } from "../i18n.ts";
import { latestById } from "../print/latest.ts";
import { Checks, Heading, Lines, Paper, Text } from "../print/parts.tsx";
import { t } from "../translate.ts";
import { cx } from "../ui.tsx";
import {
  ARMOR_LOCATIONS,
  CYBERWARE_CATEGORY_NAMES,
  ROLE_ABILITY_NAMES,
  ROLE_NAMES,
  SKILL_CATEGORY_NAMES,
  SKILL_NAMES,
  skillLabel,
  STAT_NAMES,
  type Find,
} from "./labels.ts";

type Loaded = {
  stored: StoredCharacter<CprCharacter>;
  entries: CprContentEntry[];
  extra: CprContentEntry[];
};

/** Lignes vides sous chaque table de cybermatériel, pour les poses à venir. */
const CYBERWARE_BLANK_LINES = 3;

/**
 * Un cadre de la feuille : bordure épaisse aux couleurs du jeu, titre en
 * bandeau plein. `children` est libre (table, liste, texte).
 */
function Frame({
  title,
  aside,
  className,
  children,
}: {
  title: ReactNode;
  aside?: ReactNode;
  className?: string;
  children?: ReactNode;
}) {
  return (
    <section
      className={cx(
        "pm-card flex break-inside-avoid flex-col border-2 border-accent bg-surface",
        className,
      )}
    >
      <h2 className="pm-display flex items-baseline justify-between gap-2 bg-accent px-1.5 py-0.5 text-[0.65rem] font-bold tracking-wide text-on-accent uppercase">
        <span>{title}</span>
        {aside && <span className="font-normal normal-case">{aside}</span>}
      </h2>
      <div className="flex-1 px-1.5 py-1">{children}</div>
    </section>
  );
}

/** Une ligne « libellé : valeur » des cadres d'identité et de santé. */
function Line({ label, children }: { label: string; children?: ReactNode }) {
  return (
    <div className="flex items-baseline gap-2 border-b border-line py-0.5">
      <span className="pm-display w-24 shrink-0 text-[0.6rem] font-bold tracking-wide text-accent uppercase">
        {label}
      </span>
      <span className="min-w-0 flex-1">{children}</span>
    </div>
  );
}

/** Une ligne de table vide, pour écrire à la main. */
function BlankRow({ columns }: { columns: number }) {
  return (
    <tr aria-hidden className="h-4 border-t border-line">
      <td colSpan={columns} />
    </tr>
  );
}

function CprPrintSheet({ stored, entries, extra }: Loaded) {
  const character = stored.data;
  const content = useMemo(() => createContentPack([...entries, ...extra]), [entries, extra]);
  const sheet = useMemo(() => cpr.compute(character, content), [character, content]);
  const byId = useMemo(() => latestById(entries, extra), [entries, extra]);
  // Les entrées maison du personnage passent avant le contenu partagé.
  const find: Find = (id) => character.homebrew.find((entry) => entry.id === id) ?? byId.get(id);
  const { identity, state } = character;

  // Armures et boucliers portés, chacun avec son PA restant.
  const armors = character.inventory.flatMap((instance) => {
    const entry = find(instance.ref.id);
    if (entry?.type !== "armor" || !instance.equipped) return [];
    return [{ instance, entry, sp: Math.max(0, entry.data.sp - instance.ablation) }];
  });
  // Le reste de l'inventaire : ni arme ni armure portée, imprimées en page 1.
  const gear = character.inventory.filter((instance) => {
    const type = find(instance.ref.id)?.type;
    return type !== "weapon" && !(type === "armor" && instance.equipped);
  });
  const notesOf = new Map(
    character.cyberware.map((implant) => [implant.instanceId, implant.notes]),
  );

  return (
    <>
      {/* ── Page 1 : le personnage en jeu ── */}
      <Paper landscape fill>
        <div className="grid flex-1 grid-cols-[58mm_19mm_1fr] gap-2 text-[0.65rem]">
          {/* Identité, rôle et santé. */}
          <div className="flex flex-col gap-2">
            <Frame title={t("Identité")}>
              <Line label={t("Pseudo")}>
                <span className="pm-display text-base font-bold">{identity.handle}</span>
              </Line>
              <Line label={t("Nom")}>{identity.name}</Line>
              <Line label={t("Rôle")}>
                {sheet.roles.map(({ role }) => ROLE_NAMES[role]).join(", ")}
              </Line>
              <Line label={t("Capacité de rôle")}>
                {sheet.roles
                  .map(({ ability, rank }) => `${ROLE_ABILITY_NAMES[ability] ?? ability} ${rank}`)
                  .join(", ")}
              </Line>
              {identity.portrait && (
                <img
                  src={identity.portrait}
                  alt=""
                  className="mx-auto mt-1 max-h-28 object-contain"
                />
              )}
            </Frame>
            <Frame title={t("Santé")} className="flex-1">
              <Line label={t("Points de santé")}>
                <span className="font-numeric text-base font-bold">{sheet.hp.current}</span>
                <span className="text-muted"> / {sheet.hp.max.total}</span>
              </Line>
              <Line label={t("Blessure grave")}>
                {t("sous {0} PS", [sheet.hp.seriouslyWounded])}
                <span className="block text-[0.55rem] text-muted">
                  {t("−2 à toutes les actions en blessure grave")}
                </span>
              </Line>
              <Line label={t("Sauvegarde contre la mort")}>
                <span className="font-numeric text-base font-bold">{sheet.deathSave.total}</span>
                {state.deathSavePenalty > 0 && (
                  <span className="text-muted"> {t("(malus {0})", [state.deathSavePenalty])}</span>
                )}
              </Line>
              <Line label={t("Humanité")}>
                <span className="font-numeric text-base font-bold">
                  {sheet.humanity.current.total}
                </span>
                <span className="text-muted"> / {sheet.humanity.max.total}</span>
              </Line>
              <div className="mt-1">
                <p className="pm-display text-[0.6rem] font-bold tracking-wide text-accent uppercase">
                  {t("Blessures critiques")}
                </p>
                {state.criticalInjuries.map((injury, index) => (
                  <p key={index} className="border-b border-line">
                    {injury}
                  </p>
                ))}
                <Lines count={Math.max(1, 3 - state.criticalInjuries.length)} />
              </div>
              <div className="mt-1">
                <p className="pm-display text-[0.6rem] font-bold tracking-wide text-accent uppercase">
                  {t("Addictions")}
                </p>
                <Lines count={2} />
              </div>
            </Frame>
          </div>

          {/* Les dix CARAC, en colonne. */}
          <div className="flex flex-col gap-1">
            {STATS.map((stat) => (
              <div
                key={stat}
                className="pm-card flex flex-1 flex-col items-center justify-center border-2 border-accent bg-surface"
              >
                <span className="pm-display text-[0.65rem] font-bold text-accent">
                  {STAT_NAMES[stat].short}
                </span>
                <span className="font-numeric text-lg leading-none font-bold">
                  {sheet.stats[stat].total}
                </span>
                {stat === "luck" && (
                  <span className="text-[0.55rem] text-muted">
                    {t("reste {0}", [sheet.luck.current])}
                  </span>
                )}
              </div>
            ))}
            <div className="pm-card flex flex-col items-center border-2 border-accent bg-surface py-0.5">
              <span className="pm-display text-[0.6rem] font-bold text-accent">{t("INIT")}</span>
              <span className="font-numeric text-lg leading-none font-bold">
                {sheet.initiative.total}
              </span>
            </div>
          </div>

          {/* Compétences, puis armures et armes. */}
          <div className="flex flex-col gap-2">
            <div className="columns-3 gap-2">
              {SKILL_CATEGORIES.map((category) => {
                const lines = sheet.skills.filter(
                  (line) => skillRule(line.skill).category === category,
                );
                if (lines.length === 0) return null;
                return (
                  <table
                    key={category}
                    className="mb-2 w-full break-inside-avoid border-2 border-accent bg-surface"
                  >
                    <thead>
                      <tr className="pm-display bg-accent text-[0.55rem] text-on-accent uppercase">
                        <th className="px-1 text-left">
                          {t("Compétences de {0}", [SKILL_CATEGORY_NAMES[category]])}
                        </th>
                        <th className="w-7 px-0.5">{t("NIV")}</th>
                        <th className="w-9 px-0.5">{t("CARAC")}</th>
                        <th className="w-8 px-0.5">{t("BASE")}</th>
                      </tr>
                    </thead>
                    <tbody className="text-[0.6rem]">
                      {lines.map((line) => (
                        <tr
                          key={line.specialty ? line.specialty.id : line.skill}
                          className={cx(
                            "border-t border-line",
                            line.level.total > 0 && "font-semibold",
                          )}
                        >
                          <td className="px-1 leading-tight">
                            {skillLabel(line.skill, line.specialty)}{" "}
                            <span className="font-normal text-muted">
                              ({STAT_NAMES[line.stat].short})
                            </span>
                          </td>
                          <td className="border-l border-line text-center tabular-nums">
                            {line.level.total}
                          </td>
                          <td className="border-l border-line text-center tabular-nums">
                            {sheet.stats[line.stat].total}
                          </td>
                          <td className="border-l border-line text-center font-bold tabular-nums">
                            {line.total.total}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                );
              })}
            </div>

            <div className="mt-auto grid grid-cols-[2fr_3fr] gap-2">
              <Frame
                title={t("Armure")}
                aside={
                  sheet.armor.penalty > 0
                    ? t("pénalité −{0} à RÉF, DEX et MOUV", [sheet.armor.penalty])
                    : undefined
                }
              >
                <table className="w-full">
                  <thead className="text-[0.55rem] text-muted uppercase">
                    <tr>
                      <th className="text-left font-normal">{t("Emplacement")}</th>
                      <th className="text-left font-normal">{t("Armure")}</th>
                      <th className="font-normal">{t("PA")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(["head", "body", "shield"] as const).map((location) => {
                      const worn = armors.filter(({ entry }) => entry.data.location === location);
                      const total =
                        location === "head"
                          ? sheet.armor.head.sp.total
                          : location === "body"
                            ? sheet.armor.body.sp.total
                            : worn[0]?.sp;
                      return (
                        <tr key={location} className="border-t border-line">
                          <td className="pm-display font-bold text-accent">
                            {ARMOR_LOCATIONS[location]}
                          </td>
                          <td>
                            {worn
                              .map(
                                ({ instance, entry, sp }) =>
                                  `${instance.customName || localize(entry.name)}${
                                    instance.ablation > 0 ? ` (${sp}/${entry.data.sp})` : ""
                                  }`,
                              )
                              .join(", ")}
                          </td>
                          <td className="text-center font-bold tabular-nums">
                            {worn.length > 0 || location !== "shield" ? total : ""}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </Frame>
              <Frame title={t("Armes")}>
                <table className="w-full">
                  <thead className="text-[0.55rem] text-muted uppercase">
                    <tr>
                      <th className="text-left font-normal">{t("Arme")}</th>
                      <th className="font-normal">{t("Jet")}</th>
                      <th className="font-normal">{t("DG")}</th>
                      <th className="font-normal">{t("Munitions")}</th>
                      <th className="font-normal">{t("CdT")}</th>
                      <th className="text-left font-normal">{t("Notes")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {sheet.weapons.map((weapon) => (
                      <tr key={weapon.instanceId} className="border-t border-line">
                        <td>{localize(weapon.name)}</td>
                        <td className="text-center font-bold tabular-nums">
                          {weapon.attack.total}
                        </td>
                        <td className="text-center tabular-nums">{weapon.damage}</td>
                        <td className="text-center tabular-nums">{weapon.magazine ?? ""}</td>
                        <td className="text-center tabular-nums">{weapon.rof}</td>
                        <td className="text-muted">
                          {SKILL_NAMES[weapon.skill]}
                          {weapon.equipped && ` · ${t("en main")}`}
                        </td>
                      </tr>
                    ))}
                    {Array.from({ length: Math.max(0, 3 - sheet.weapons.length) }, (_, index) => (
                      <BlankRow key={index} columns={6} />
                    ))}
                  </tbody>
                </table>
              </Frame>
            </div>
          </div>
        </div>
      </Paper>

      {/* ── Page 2 : parcours et équipement ── */}
      <Paper landscape fill>
        <div className="grid flex-1 grid-cols-2 gap-3 text-xs">
          <div className="flex flex-col gap-2">
            <Frame title={t("Progression")}>
              <Line label={t("Points d'amélioration")}>
                {t("{0} disponibles · {1} gagnés · {2} dépensés", [
                  sheet.ip.available,
                  sheet.ip.earned,
                  sheet.ip.spent,
                ])}
              </Line>
              <Line label={t("Réputation")} />
              <Line label={t("Chance dépensée")}>
                <Checks
                  label={t("Chance dépensée")}
                  max={sheet.luck.max}
                  filled={state.luckSpent}
                />
              </Line>
            </Frame>
            <Heading className="mt-1">{t("Parcours")}</Heading>
            <Frame title={t("Parcours de vie")} className="flex-1">
              <Text value={identity.lifepath} blank={18} />
            </Frame>
          </div>
          <div className="flex flex-col gap-2">
            <Frame title={t("Équipement")} aside={t("{0} eb", [character.eurobucks])}>
              <table className="w-full">
                <thead className="text-[0.55rem] text-muted uppercase">
                  <tr>
                    <th className="text-left font-normal">{t("Objet")}</th>
                    <th className="w-8 font-normal">{t("Qté")}</th>
                    <th className="text-left font-normal">{t("Notes")}</th>
                  </tr>
                </thead>
                <tbody>
                  {gear.map((instance) => (
                    <tr key={instance.instanceId} className="border-t border-line">
                      <td>{instance.customName || localize(find(instance.ref.id)?.name)}</td>
                      <td className="text-center tabular-nums">{instance.quantity}</td>
                      <td className="text-muted">{instance.notes}</td>
                    </tr>
                  ))}
                  {Array.from({ length: Math.max(0, 10 - gear.length) }, (_, index) => (
                    <BlankRow key={index} columns={3} />
                  ))}
                </tbody>
              </table>
              {character.inventoryNotes && (
                <div className="mt-1 border-t border-line-strong pt-1">
                  <Text value={character.inventoryNotes} />
                </div>
              )}
            </Frame>
            <Frame title={t("Style et description")}>
              <Text value={identity.description} blank={4} />
            </Frame>
            <Frame title={t("Logement, loyer, niveau de vie")}>
              <Lines count={2} />
            </Frame>
            <Frame title={t("Notes")} className="flex-1">
              <Text value={identity.notes} blank={6} />
            </Frame>
          </div>
        </div>
      </Paper>

      {/* ── Page 3 : cybermatériel ── */}
      <Paper landscape>
        <Heading>{t("Cybermatériel")}</Heading>
        <div className="columns-3 gap-3 text-xs">
          {[...CYBERWARE_CATEGORIES, "unknown" as const].map((category) => {
            const lines = sheet.cyberware.filter((line) => line.category === category);
            // Les implants dont le contenu a disparu n'ont une table que s'il y en a.
            if (category === "unknown" && lines.length === 0) return null;
            return (
              <table
                key={category}
                className="mb-3 w-full break-inside-avoid border-2 border-accent bg-surface"
              >
                <thead>
                  <tr className="pm-display bg-accent text-[0.6rem] text-on-accent uppercase">
                    <th className="px-1 text-left">{CYBERWARE_CATEGORY_NAMES[category]}</th>
                    <th className="w-10">{t("HUM")}</th>
                    <th className="px-1 text-left">{t("Données")}</th>
                  </tr>
                </thead>
                <tbody>
                  {lines.map((line) => (
                    <tr key={line.instanceId} className="border-t border-line">
                      <td className={cx("px-1", line.parentId && "pl-3")}>
                        {line.parentId && "↳ "}
                        {localize(line.name)}
                        {line.slots && (
                          <span className="text-muted">
                            {" "}
                            ({line.slots.used}/{line.slots.max})
                          </span>
                        )}
                      </td>
                      <td className="text-center tabular-nums">−{line.humanityLoss}</td>
                      <td className="px-1 text-muted">{notesOf.get(line.instanceId)}</td>
                    </tr>
                  ))}
                  {Array.from({ length: CYBERWARE_BLANK_LINES }, (_, index) => (
                    <BlankRow key={index} columns={3} />
                  ))}
                </tbody>
              </table>
            );
          })}
        </div>
      </Paper>
    </>
  );
}

/** Fiche Cyberpunk RED à imprimer. `loaded` vient de `loadCprSheet`. */
export function CprPrint({ loaded }: { loaded: unknown }) {
  return <CprPrintSheet {...(loaded as Loaded)} />;
}
