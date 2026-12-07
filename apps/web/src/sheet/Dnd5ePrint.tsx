/**
 * Fiche D&D 5e à imprimer, organisée comme la feuille de personnage
 * officielle :
 *
 * - Page 1 : bandeau (classe et niveau, historique, race, alignement…), puis
 *   trois colonnes : caractéristiques, sauvegardes et compétences ; CA,
 *   points de vie, dés de vie, attaques et équipement ; personnalité et
 *   capacités.
 * - Page 2 : apparence, histoire, alliés et notes, trésor.
 * - Ensuite : le texte des capacités, puis (lanceurs de sorts) la page des
 *   sorts par niveau avec leurs emplacements, et le texte des sorts. Ces
 *   textes continuent sur la page suivante s'il le faut.
 *
 * Ce qui se dépense en partie (PV, emplacements, ressources, dés de vie,
 * jets contre la mort) s'imprime en cases, cochées selon l'état actuel.
 */
import { useMemo, type ReactNode } from "react";
import { createContentPack } from "@polymorphe/core";
import {
  ABILITIES,
  dnd5e,
  SKILL_ABILITIES,
  SKILLS,
  type Dnd5eCharacter,
  type Dnd5eContentEntry,
  type ItemInstance,
  type ProficiencyLevel,
} from "@polymorphe/dnd5e";
import type { StoredCharacter } from "../api.ts";
import {
  ABILITY_NAMES,
  DAMAGE_TYPES,
  humanize,
  localize,
  PROFICIENCY_NAMES,
  RECHARGE_NAMES,
  RESOURCE_NAMES,
  signed,
  SKILL_NAMES,
  WEAPON_PROPERTIES,
} from "../i18n.ts";
import { latestById } from "../print/latest.ts";
import {
  Box,
  Checks,
  Described,
  Field,
  Heading,
  Lines,
  Paper,
  Row,
  Stat,
  Text,
} from "../print/parts.tsx";
import { t } from "../translate.ts";
import { cx } from "../ui.tsx";
import { mergeChosenOptions, sourceFeatureSummary } from "./featureSummary.ts";
import { entryName } from "./labels.ts";
import { proficiencyGroups } from "./tabs/FeaturesTab.tsx";
import { COINS } from "./tabs/InventoryTab.tsx";
import { distance, weight } from "../units.ts";
import { sourceName } from "./tabs/SpellsTab.tsx";

type Loaded = {
  stored: StoredCharacter<Dnd5eCharacter>;
  entries: Dnd5eContentEntry[];
  extra: Dnd5eContentEntry[];
};

type Find = (id: string) => Dnd5eContentEntry | undefined;

/** Au-delà de ce maximum, une ressource s'imprime « reste / max » plutôt qu'en cases. */
const MAX_CHECKS = 10;

/**
 * Lignes à écrire sous chaque niveau de sort (0 à 9), comme sur la page des
 * sorts officielle : de quoi remplir trois colonnes. Un niveau qui a plus de
 * sorts s'allonge d'autant.
 */
const SPELL_LINES = [8, 12, 12, 12, 12, 9, 7, 7, 7, 7];

/** Niveaux de sorts de chaque colonne de la page des sorts. */
const SPELL_COLUMNS = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8, 9],
];

/** Pastille de maîtrise : vide, à moitié, pleine, ou doublée pour l'expertise. */
function Proficiency({ level }: { level: ProficiencyLevel }) {
  return (
    <span
      role="img"
      aria-label={PROFICIENCY_NAMES[level]}
      className={cx(
        "mr-1 inline-block h-2.5 w-2.5 shrink-0 rounded-full border border-ink-soft align-middle",
        level === "half" && "bg-track",
        level === "full" && "bg-ink-soft",
        level === "expertise" && "bg-ink-soft ring-2 ring-line-strong",
      )}
    />
  );
}

/** Objets de l'inventaire, chacun suivi de son contenu, avec leur profondeur. */
function inventoryTree(
  inventory: readonly ItemInstance[],
): { item: ItemInstance; depth: number }[] {
  const known = new Set(inventory.map((item) => item.instanceId));
  const childrenOf = new Map<string, ItemInstance[]>();
  for (const item of inventory) {
    // Un contenant disparu : l'objet revient à la racine.
    const parent = item.containerId && known.has(item.containerId) ? item.containerId : "";
    childrenOf.set(parent, [...(childrenOf.get(parent) ?? []), item]);
  }
  const rows: { item: ItemInstance; depth: number }[] = [];
  const visit = (parent: string, depth: number) => {
    for (const item of childrenOf.get(parent) ?? []) {
      rows.push({ item, depth });
      visit(item.instanceId, depth + 1);
    }
  };
  visit("", 0);
  return rows;
}

/**
 * Bandeau d'une page : le nom du personnage à gauche, un cadre de champs à
 * droite, comme en haut de chaque page de la feuille officielle.
 */
function Banner({
  name,
  label,
  primary = false,
  children,
}: {
  name: string;
  label: string;
  /** Le nom est le titre du document : sur la première page seulement. */
  primary?: boolean;
  children: ReactNode;
}) {
  const Name = primary ? "h1" : "p";
  return (
    <header className="mb-3 grid grid-cols-[1fr_2fr] items-end gap-3">
      <div>
        <Name className="pm-display truncate border-b-2 border-accent text-2xl leading-tight font-bold">
          {name}
        </Name>
        <p className="text-[0.6rem] tracking-wide text-muted uppercase">{label}</p>
      </div>
      <div className="grid grid-cols-3 gap-x-3 gap-y-1 rounded-card border border-line-strong px-3 py-1.5">
        {children}
      </div>
    </header>
  );
}

/** Une petite valeur encadrée suivie de son libellé : inspiration, maîtrise, perception passive. */
function Inline({ value, label }: { value: ReactNode; label: string }) {
  return (
    <div className="flex items-center gap-2 rounded-card border border-line-strong px-2 py-1">
      <span className="font-numeric text-base font-semibold">{value}</span>
      <span className="text-[0.6rem] font-semibold tracking-wide uppercase">{label}</span>
    </div>
  );
}

function Dnd5ePrintSheet({ stored, entries, extra }: Loaded) {
  const character = stored.data;
  const content = useMemo(() => createContentPack([...entries, ...extra]), [entries, extra]);
  const sheet = useMemo(() => dnd5e.compute(character, content), [character, content]);
  const byId = useMemo(() => latestById(entries, extra), [entries, extra]);
  // Les objets maison du personnage passent avant le contenu partagé.
  const find: Find = (id) => character.homebrew.find((entry) => entry.id === id) ?? byId.get(id);
  const { state, identity } = character;
  const name = identity.name || t("Sans nom");

  const classes = Object.entries(sheet.classLevels).map(
    ([classId, level]) => `${entryName(find, classId)} ${level}`,
  );
  const origin = character.subrace ?? character.race;
  const { pact } = sheet.spellcasting;
  const spells = character.spells
    .map((spell) => {
      const entry = find(spell.spellRef.id);
      return {
        spell,
        data: entry?.type === "spell" ? entry.data : undefined,
        name: entryName(find, spell.spellRef.id),
      };
    })
    .sort((a, b) => (a.data?.level ?? 0) - (b.data?.level ?? 0) || a.name.localeCompare(b.name));
  const features = mergeChosenOptions(sheet.features);
  const proficiencies = proficiencyGroups(sheet, find);
  const hitDice = Object.entries(sheet.hitDice);
  const casters = sheet.spellcasting.classes;
  const spellPage = casters.length > 0 || spells.length > 0;
  const featureSource = (id: string) => entryName(find, id.split("#")[0] ?? "");

  return (
    <>
      {/* ── Page 1 : le personnage en jeu ── */}
      <Paper fill>
        <Banner primary name={name} label={t("Nom du personnage")}>
          <Field label={t("Classe et niveau")} value={classes.join(", ")} />
          <Field
            label={t("Historique")}
            value={character.background && entryName(find, character.background.ref.id)}
          />
          <Field label={t("Nom du joueur")} />
          <Field label={t("Race")} value={origin && entryName(find, origin.ref.id)} />
          <Field label={t("Alignement")} value={identity.alignment} />
          <Field label={t("Points d'expérience")} />
        </Banner>

        <div className="grid flex-1 grid-cols-3 gap-2.5 text-xs">
          {/* Colonne 1 : caractéristiques, sauvegardes, compétences. */}
          <div className="flex flex-col gap-2">
            <div className="grid grid-cols-[19mm_1fr] gap-2">
              <div className="flex flex-col gap-1.5 rounded-card bg-surface-2 p-1">
                {ABILITIES.map((ability) => (
                  <Stat
                    key={ability}
                    labelAt="top"
                    className="bg-surface"
                    label={ABILITY_NAMES[ability]}
                    value={signed(sheet.abilities[ability].modifier)}
                    detail={sheet.abilities[ability].score.total}
                  />
                ))}
              </div>
              <div className="flex flex-col gap-2">
                <Inline
                  value={
                    <Checks label={t("Inspiration")} max={1} filled={state.inspiration ? 1 : 0} />
                  }
                  label={t("Inspiration")}
                />
                <Inline value={signed(sheet.proficiencyBonus)} label={t("Bonus de maîtrise")} />
                <Box title={t("Jets de sauvegarde")} titleAt="bottom">
                  <ul>
                    {ABILITIES.map((ability) => (
                      <Row
                        key={ability}
                        label={
                          <>
                            <Proficiency
                              level={sheet.saves[ability].proficient ? "full" : "none"}
                            />
                            <span className="mr-1 inline-block w-6 tabular-nums">
                              {signed(sheet.saves[ability].bonus.total)}
                            </span>
                            {ABILITY_NAMES[ability]}
                          </>
                        }
                      />
                    ))}
                  </ul>
                </Box>
                <Box title={t("Compétences")} titleAt="bottom" className="flex-1">
                  <ul className="text-[0.68rem]">
                    {[...SKILLS]
                      .sort((a, b) => SKILL_NAMES[a].localeCompare(SKILL_NAMES[b]))
                      .map((skill) => (
                        <Row
                          key={skill}
                          label={
                            <>
                              <Proficiency level={sheet.skills[skill].proficiency} />
                              <span className="mr-1 inline-block w-6 tabular-nums">
                                {signed(sheet.skills[skill].bonus.total)}
                              </span>
                              {SKILL_NAMES[skill]}
                            </>
                          }
                          detail={ABILITY_NAMES[SKILL_ABILITIES[skill]].slice(0, 3)}
                        />
                      ))}
                  </ul>
                </Box>
              </div>
            </div>
            <Inline
              value={sheet.passivePerception.total}
              label={t("Sagesse (Perception) passive")}
            />
            <Box title={t("Maîtrises et langues")} titleAt="bottom" className="flex-1">
              <dl>
                {proficiencies.map((group) => (
                  <div key={group.label} className="py-0.5">
                    <dt className="inline font-semibold">{group.label} : </dt>
                    <dd className="inline">{group.values.join(", ")}</dd>
                  </div>
                ))}
              </dl>
            </Box>
          </div>

          {/* Colonne 2 : combat, points de vie, attaques, équipement. */}
          <div className="flex flex-col gap-2 rounded-card bg-surface-2 p-1.5">
            <div className="grid grid-cols-3 gap-1.5">
              <Stat className="bg-surface" label={t("CA")} value={sheet.ac.total} />
              <Stat
                className="bg-surface"
                label={t("Initiative")}
                value={signed(sheet.initiative.total)}
              />
              <Stat
                className="bg-surface"
                label={t("Vitesse")}
                value={distance(sheet.speed.total)}
              />
            </div>
            <Box title={t("Points de vie actuels")} titleAt="bottom" className="bg-surface">
              <p className="flex justify-between border-b border-line text-[0.65rem] text-muted">
                {t("Maximum de points de vie")}
                <span className="font-semibold text-ink">{sheet.hpMax.total}</span>
              </p>
              <p className="py-1 text-center font-numeric text-2xl font-semibold">
                {state.hp.current}
              </p>
            </Box>
            <Box title={t("Points de vie temporaires")} titleAt="bottom" className="bg-surface">
              <p className="min-h-6 text-center font-numeric text-xl font-semibold">
                {state.hp.temp > 0 ? state.hp.temp : ""}
              </p>
            </Box>
            <div className="grid grid-cols-2 gap-1.5">
              <Box title={t("Dés de vie")} titleAt="bottom" className="bg-surface">
                <ul>
                  {hitDice.map(([die, total]) => (
                    <li key={die} className="flex items-center justify-between gap-1 py-px">
                      <span className="tabular-nums">
                        {total}
                        {die}
                      </span>
                      {total <= MAX_CHECKS ? (
                        <Checks
                          label={t("Dé de vie {0}", [die])}
                          max={total}
                          filled={state.hitDiceUsed[die] ?? 0}
                        />
                      ) : (
                        `${total - (state.hitDiceUsed[die] ?? 0)} / ${total}`
                      )}
                    </li>
                  ))}
                </ul>
              </Box>
              <Box title={t("JdS contre la mort")} titleAt="bottom" className="bg-surface">
                <p className="flex items-center justify-between gap-1 py-px">
                  {t("Succès")}
                  <Checks
                    label={t("Succès")}
                    max={3}
                    filled={state.deathSaves.successes}
                    shape="round"
                  />
                </p>
                <p className="flex items-center justify-between gap-1 py-px">
                  {t("Échecs")}
                  <Checks
                    label={t("Échecs")}
                    max={3}
                    filled={state.deathSaves.failures}
                    shape="round"
                  />
                </p>
              </Box>
            </div>
            <Box title={t("Attaques et incantations")} titleAt="bottom" className="bg-surface">
              <table className="w-full">
                <thead className="text-[0.6rem] text-muted uppercase">
                  <tr>
                    <th className="text-left font-normal">{t("Nom")}</th>
                    <th className="font-normal">{t("Att")}</th>
                    <th className="text-left font-normal">{t("Dégâts/type")}</th>
                  </tr>
                </thead>
                <tbody>
                  {sheet.attacks.map((attack) => (
                    <tr key={attack.instanceId} className="border-t border-line">
                      <td>{localize(attack.name)}</td>
                      <td className="text-center font-semibold tabular-nums">
                        {signed(attack.attack.total)}
                      </td>
                      <td>
                        {attack.damage &&
                          `${attack.damage.dice}${signed(attack.damage.bonus.total)} ${
                            DAMAGE_TYPES[attack.damage.type] ?? attack.damage.type
                          }`}
                      </td>
                    </tr>
                  ))}
                  {/* Des lignes libres sous les armes équipées, comme sur la feuille. */}
                  {Array.from({ length: Math.max(0, 3 - sheet.attacks.length) }, (_, index) => (
                    <tr key={`blank-${index}`} className="h-4 border-t border-line">
                      <td colSpan={3} />
                    </tr>
                  ))}
                </tbody>
              </table>
              {sheet.attacks.some((attack) => attack.properties.length > 0) && (
                <p className="mt-1 text-[0.65rem] text-muted">
                  {sheet.attacks
                    .filter((attack) => attack.properties.length > 0)
                    .map(
                      (attack) =>
                        `${localize(attack.name)} : ${attack.properties
                          .map((property) => WEAPON_PROPERTIES[property] ?? property)
                          .join(", ")}`,
                    )
                    .join(" · ")}
                </p>
              )}
              {sheet.resources.length > 0 && (
                <ul className="mt-1 border-t border-line-strong pt-1">
                  {sheet.resources.map((resource) => {
                    const max = resource.max.total;
                    const used = state.resourcesUsed[resource.id] ?? 0;
                    const label =
                      localize(resource.name) ||
                      RESOURCE_NAMES[resource.id] ||
                      humanize(resource.id);
                    return (
                      <Row
                        key={resource.id}
                        label={label}
                        detail={RECHARGE_NAMES[resource.recharge] ?? resource.recharge}
                        value={
                          resource.pool || max > MAX_CHECKS ? (
                            `${max - used} / ${max}`
                          ) : (
                            <Checks label={label} max={max} filled={used} />
                          )
                        }
                      />
                    );
                  })}
                </ul>
              )}
            </Box>
            <Box
              title={t("Équipement")}
              titleAt="bottom"
              aside={weight(sheet.inventory.carried)}
              className="flex-1 bg-surface"
            >
              <div className="grid grid-cols-[11mm_1fr] gap-2">
                {/* Les pièces, de la plus faible à la plus forte, comme sur la feuille. */}
                <ul className="flex flex-col gap-1">
                  {[...COINS].reverse().map(({ unit, label }) => (
                    <li
                      key={unit}
                      className="flex flex-col items-center rounded-card border border-line-strong text-center"
                    >
                      <span className="text-[0.55rem] text-muted uppercase">{label}</span>
                      <span className="tabular-nums">{character.currency[unit]}</span>
                    </li>
                  ))}
                </ul>
                <ul>
                  {inventoryTree(character.inventory).map(({ item, depth }) => (
                    <Row
                      key={item.instanceId}
                      className={depth > 0 ? "pl-3" : undefined}
                      label={
                        <>
                          {depth > 0 && "↳ "}
                          {item.customName || entryName(find, item.ref.id)}
                        </>
                      }
                      detail={[item.equipped && t("équipé"), item.attuned && t("harmonisé")]
                        .filter(Boolean)
                        .join(", ")}
                      value={item.quantity !== 1 ? `×${item.quantity}` : undefined}
                    />
                  ))}
                </ul>
              </div>
            </Box>
          </div>

          {/* Colonne 3 : personnalité, capacités. */}
          <div className="flex flex-col gap-2">
            <div className="flex flex-col gap-1.5 rounded-card bg-surface-2 p-1.5">
              <Box title={t("Traits de personnalité")} titleAt="bottom" className="bg-surface">
                <Text value={identity.traits} blank={2} />
              </Box>
              <Box title={t("Idéaux")} titleAt="bottom" className="bg-surface">
                <Text value={identity.ideals} blank={2} />
              </Box>
              <Box title={t("Liens")} titleAt="bottom" className="bg-surface">
                <Text value={identity.bonds} blank={2} />
              </Box>
              <Box title={t("Défauts")} titleAt="bottom" className="bg-surface">
                <Text value={identity.flaws} blank={2} />
              </Box>
            </div>
            <Box title={t("Capacités et traits")} titleAt="bottom" className="flex-1">
              <ul>
                {features.map((feature) => (
                  <Row
                    key={feature.id}
                    label={localize(feature.name)}
                    detail={featureSource(feature.id)}
                  />
                ))}
              </ul>
              {features.length > 0 && (
                <p className="mt-1 text-[0.6rem] text-muted italic">
                  {t("Le détail des capacités suit la page 2.")}
                </p>
              )}
            </Box>
          </div>
        </div>
      </Paper>

      {/* ── Page 2 : le personnage raconté ── */}
      <Paper fill>
        <Banner name={name} label={t("Nom du personnage")}>
          <Field label={t("Âge")} />
          <Field label={t("Taille")} />
          <Field label={t("Poids")} />
          <Field label={t("Yeux")} />
          <Field label={t("Peau")} />
          <Field label={t("Cheveux")} />
        </Banner>
        <div className="grid flex-1 grid-cols-[1fr_2fr] gap-2.5">
          <div className="flex flex-col gap-2.5">
            <Box title={t("Apparence du personnage")} titleAt="bottom">
              {identity.portrait && (
                <img
                  src={identity.portrait}
                  alt=""
                  className="mx-auto mb-1 max-h-48 rounded-card object-contain"
                />
              )}
              <Text value={identity.description} blank={6} />
            </Box>
            <Box title={t("Histoire du personnage")} titleAt="bottom" className="flex-1">
              <Text value={identity.backstory} blank={16} />
            </Box>
          </div>
          <div className="flex flex-col gap-2.5">
            <Box title={t("Alliés, organisations et notes")} titleAt="bottom">
              <Text value={identity.notes} blank={8} />
            </Box>
            <Box title={t("Capacités supplémentaires")} titleAt="bottom">
              <Lines count={10} />
            </Box>
            <Box title={t("Trésor")} titleAt="bottom" className="flex-1">
              <Text value={character.inventoryNotes} blank={6} />
            </Box>
          </div>
        </div>
      </Paper>

      {/* ── Le texte des capacités, sur autant de pages qu'il faut ── */}
      {features.length > 0 && (
        <Paper>
          <Heading>{t("Capacités et traits")}</Heading>
          <div className="columns-2 gap-4">
            {features.map((feature) => (
              <Described
                key={feature.id}
                name={localize(feature.name)}
                detail={featureSource(feature.id)}
              >
                {localize(feature.description) || sourceFeatureSummary(feature.id, find).join("\n")}
              </Described>
            ))}
          </div>
        </Paper>
      )}

      {/* ── Les sorts par niveau ── */}
      {spellPage && (
        <Paper>
          <header className="mb-3 grid grid-cols-[1fr_2fr] items-end gap-3">
            <div>
              <p className="pm-display truncate border-b-2 border-accent text-xl leading-tight font-bold">
                {casters.length > 0
                  ? casters
                      .map(
                        (caster) =>
                          `${entryName(find, caster.classId)} (${ABILITY_NAMES[caster.ability]})`,
                      )
                      .join(", ")
                  : t("Sorts")}
              </p>
              <p className="text-[0.6rem] tracking-wide text-muted uppercase">
                {t("Classe d'incantation (caractéristique d'incantation)")}
              </p>
            </div>
            <div className="grid grid-cols-3 gap-2 rounded-card bg-surface-2 p-1.5">
              <Stat className="bg-surface" label={t("Sorts à préparer chaque jour")} value=" " />
              <Stat
                className="bg-surface"
                label={t("DD de sauvegarde des sorts")}
                value={casters.map((caster) => caster.dc.total).join(" / ") || " "}
              />
              <Stat
                className="bg-surface"
                label={t("Bonus d'attaque avec un sort")}
                value={casters.map((caster) => signed(caster.attack.total)).join(" / ") || " "}
              />
            </div>
          </header>
          <div className="grid grid-cols-3 gap-3 text-xs">
            {SPELL_COLUMNS.map((levels) => (
              <div key={levels[0]} className="flex flex-col gap-3">
                {levels.map((level) => {
                  const known = spells.filter(({ data }) => (data?.level ?? 0) === level);
                  const slots = sheet.spellcasting.slots[level] ?? 0;
                  return (
                    <section key={level} className="break-inside-avoid">
                      <h3 className="flex items-center gap-2 rounded-card border border-line-strong bg-surface-2 px-1.5 py-0.5">
                        <span className="pm-display font-numeric text-base font-bold">{level}</span>
                        {level === 0 ? (
                          <span className="text-[0.6rem] font-semibold tracking-wide uppercase">
                            {t("Sorts mineurs")}
                          </span>
                        ) : (
                          <>
                            <span className="w-4 text-center tabular-nums">{slots || ""}</span>
                            {slots > 0 && (
                              <Checks
                                label={t("Emplacement de niveau {0}", [level])}
                                max={slots}
                                filled={state.spellSlotsUsed[String(level)] ?? 0}
                              />
                            )}
                            {pact?.slotLevel === level && (
                              <span className="ml-auto flex items-center gap-1 text-[0.6rem]">
                                {t("pacte")}
                                <Checks
                                  label={t("Emplacement de pacte")}
                                  max={pact.count}
                                  filled={state.pactSlotsUsed}
                                />
                              </span>
                            )}
                          </>
                        )}
                      </h3>
                      <ul>
                        {known.map(({ spell, name: spellName }) => (
                          <li
                            key={spell.spellRef.id}
                            className="flex h-5 items-center gap-1.5 border-b border-line"
                          >
                            {level > 0 && (
                              <Checks
                                label={t("Préparé")}
                                max={1}
                                filled={spell.prepared ? 1 : 0}
                              />
                            )}
                            {spellName}
                          </li>
                        ))}
                        {Array.from(
                          { length: Math.max(0, (SPELL_LINES[level] ?? 0) - known.length) },
                          (_, index) => (
                            <li
                              key={`blank-${index}`}
                              aria-hidden
                              className="flex h-5 items-center border-b border-line"
                            >
                              {level > 0 && <Checks label={t("Préparé")} max={1} />}
                            </li>
                          ),
                        )}
                      </ul>
                    </section>
                  );
                })}
              </div>
            ))}
          </div>
        </Paper>
      )}

      {/* ── Le texte des sorts connus ── */}
      {spells.length > 0 && (
        <Paper>
          <Heading>{t("Description des sorts")}</Heading>
          <div className="columns-2 gap-4">
            {spells.map(({ spell, data, name: spellName }) => (
              <Described
                key={spell.spellRef.id}
                name={spellName}
                detail={[
                  data && (data.level === 0 ? t("sort mineur") : t("niveau {0}", [data.level])),
                  sourceName(spell.source, find),
                ]
                  .filter(Boolean)
                  .join(" · ")}
              >
                {data && (
                  <>
                    <p className="italic">
                      {[
                        localize(data.castingTime),
                        localize(data.range),
                        localize(data.duration),
                        data.concentration && t("concentration"),
                        data.ritual && t("rituel"),
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                    {localize(data.description)}
                    {data.higherLevels && `\n${localize(data.higherLevels)}`}
                  </>
                )}
              </Described>
            ))}
          </div>
        </Paper>
      )}
    </>
  );
}

/** Fiche D&D 5e à imprimer. `loaded` vient de `loadDnd5eSheet`. */
export function Dnd5ePrint({ loaded }: { loaded: unknown }) {
  return <Dnd5ePrintSheet {...(loaded as Loaded)} />;
}
