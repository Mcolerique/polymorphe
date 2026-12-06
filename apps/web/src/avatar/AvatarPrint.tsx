/**
 * Fiche Avatar Legends à imprimer, en deux pages comme un livret :
 *
 * - Page 1 : nom du livret et du personnage, origines, attitude,
 *   entraînement, statuts ; bandeau des caractéristiques, de la fatigue, de
 *   l'équilibre entre les deux principes et des états ; puis la
 *   particularité du livret et ses manœuvres, celles prises cochées.
 * - Page 2 : le personnage (apparence, histoire, relations), moment
 *   d'équilibre, comment éliminer les états, progression et évolutions ;
 *   à droite, les techniques de combat et leur maîtrise.
 */
import { useMemo, type ReactNode } from "react";
import { createContentPack } from "@polymorphe/core";
import {
  ADVANCEMENT_LIMITS,
  ADVANCEMENTS,
  APPROACH_IDS,
  avatar,
  BACKGROUNDS,
  BALANCE_LIMIT,
  CONDITION_IDS,
  CONDITIONS,
  FATIGUE_MAX,
  GROWTH_PER_ADVANCEMENT,
  MASTERY_LEVELS,
  NEGATIVE_STATUSES,
  POSITIVE_STATUSES,
  STATS,
  TRAININGS,
  type AvatarCharacter,
  type AvatarContentEntry,
} from "@polymorphe/avatar";
import type { StoredCharacter } from "../api.ts";
import { localize } from "../i18n.ts";
import { latestById } from "../print/latest.ts";
import { Checks, Described, Field, Heading, Lines, Paper, Text, Tick } from "../print/parts.tsx";
import { t } from "../translate.ts";
import { cx } from "../ui.tsx";
import {
  ADVANCEMENT_NAMES,
  APPROACH_NAMES,
  BACKGROUND_NAMES,
  BASIC_MOVE_NAMES,
  CONDITION_CLEARING,
  CONDITION_NAMES,
  GROWTH_QUESTIONS,
  MASTERY_NAMES,
  STAT_NAMES,
  STATUS_NAMES,
  TRAINING_NAMES,
} from "./labels.ts";
import { signed } from "./Stats.tsx";

type Loaded = {
  stored: StoredCharacter<AvatarCharacter>;
  entries: AvatarContentEntry[];
  extra: AvatarContentEntry[];
};

/** Nombre d'emplacements de techniques sur la page 2, pris ou à remplir. */
const TECHNIQUE_SLOTS = 6;

/** Petit titre de partie, dans la police du jeu. */
function Title({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <h2 className={cx("pm-display text-sm leading-tight font-bold text-accent", className)}>
      {children}
    </h2>
  );
}

/** Un rond coché ou non, avec sa lettre : la maîtrise d'une technique (A, P, M). */
function Mastery({ letter, checked, label }: { letter: string; checked: boolean; label: string }) {
  return (
    <span className="inline-flex items-center gap-0.5" role="img" aria-label={label}>
      <span className="pm-display font-bold">{letter}</span>
      <span
        className={cx(
          "inline-block h-2.5 w-2.5 rounded-full border border-ink-soft",
          checked && "bg-ink-soft",
        )}
      />
    </span>
  );
}

function AvatarPrintSheet({ stored, entries, extra }: Loaded) {
  const character = stored.data;
  const content = useMemo(() => createContentPack([...entries, ...extra]), [entries, extra]);
  const sheet = useMemo(() => avatar.compute(character, content), [character, content]);
  const byId = useMemo(() => latestById(entries, extra), [entries, extra]);
  const { identity, state } = character;
  const playbookEntry = character.playbook ? byId.get(character.playbook.id) : undefined;
  const playbook = playbookEntry?.type === "playbook" ? playbookEntry.data : undefined;
  const [first, second] = sheet.principles;
  // De l'extrémité du premier principe (à gauche) à celle du second.
  const positions = Array.from({ length: BALANCE_LIMIT * 2 + 1 }, (_, i) => BALANCE_LIMIT - i);
  const taken = new Set(sheet.moves.map((move) => `${move.playbookId}:${move.moveId}`));
  const otherMoves = sheet.moves.filter((move) => !move.ownPlaybook);
  const questions = [
    ...GROWTH_QUESTIONS,
    ...(playbook?.growthQuestion ? [localize(playbook.growthQuestion)] : []),
  ];
  const takenCount = (kind: (typeof ADVANCEMENTS)[number]) =>
    character.advancements.filter((advancement) => advancement.kind === kind).length;

  return (
    <>
      {/* ── Page 1 : le livret en jeu ── */}
      <Paper className="text-xs">
        <header className="mb-2 grid grid-cols-[1fr_auto] gap-4">
          <div>
            <div className="flex items-end gap-3">
              <h1 className="pm-display text-3xl leading-none font-bold uppercase">
                {sheet.playbook ? localize(sheet.playbook.name) : t("Sans livret")}
              </h1>
              <Field label={t("Nom")} value={identity.name} className="flex-1" />
            </div>
            <div className="mt-2 grid grid-cols-[1fr_1.4fr] gap-4">
              <div>
                <Title>{t("Origine")}</Title>
                <ul className="grid grid-cols-2">
                  {BACKGROUNDS.map((background) => (
                    <Tick
                      key={background}
                      label={BACKGROUND_NAMES[background]}
                      checked={character.backgrounds.includes(background)}
                    >
                      {BACKGROUND_NAMES[background]}
                    </Tick>
                  ))}
                </ul>
                <Title className="mt-1">{t("Attitude")}</Title>
                {playbook && playbook.demeanors.length > 0 ? (
                  <ul className="grid grid-cols-2">
                    {playbook.demeanors.map((demeanor) => (
                      <Tick
                        key={demeanor}
                        label={demeanor}
                        checked={identity.demeanor.toLowerCase().includes(demeanor.toLowerCase())}
                      >
                        {demeanor}
                      </Tick>
                    ))}
                  </ul>
                ) : (
                  <p className="border-b border-line">{identity.demeanor}</p>
                )}
              </div>
              <div>
                <Title>{t("Votre entraînement")}</Title>
                <ul className="mt-1 grid grid-cols-3 gap-1">
                  {TRAININGS.map((training) => (
                    <li
                      key={training}
                      className={cx(
                        "rounded-card border px-1 py-1 text-center text-[0.65rem] leading-tight",
                        character.trainings.includes(training)
                          ? "border-accent font-bold"
                          : "border-line text-muted",
                      )}
                    >
                      <Checks
                        label={TRAINING_NAMES[training]}
                        max={1}
                        filled={character.trainings.includes(training) ? 1 : 0}
                        shape="diamond"
                      />
                      <span className="block">{TRAINING_NAMES[training]}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
            <div className="mt-2 rounded-card border border-line-strong px-2 py-1">
              <span className="text-[0.6rem] tracking-wide text-muted uppercase">
                {t("Style de combat")} :{" "}
              </span>
              {identity.fightingStyle}
            </div>
          </div>
          <div className="w-40">
            <Title>{t("Statuts")}</Title>
            <div className="grid grid-cols-2 gap-x-2">
              {[POSITIVE_STATUSES, NEGATIVE_STATUSES].map((group, index) => (
                <div key={index}>
                  <p className="text-[0.55rem] font-bold tracking-wide text-muted uppercase">
                    {index === 0 ? t("Positifs") : t("Négatifs")}
                  </p>
                  <ul>
                    {group.map((status) => (
                      <Tick
                        key={status}
                        label={STATUS_NAMES[status]}
                        checked={state.statuses.includes(status)}
                      >
                        {STATUS_NAMES[status]}
                      </Tick>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
            {identity.portrait && (
              <img
                src={identity.portrait}
                alt=""
                className="mt-2 max-h-28 w-full rounded-card object-cover"
              />
            )}
          </div>
        </header>

        {/* Bandeau : caractéristiques et fatigue, équilibre, états. */}
        <div className="mb-3 grid grid-cols-[1fr_1.3fr_1.2fr] gap-3 rounded-card border border-line-strong bg-surface-2 p-2">
          <div>
            <Title>{t("Caracs")}</Title>
            <ul className="mt-1 flex flex-col gap-1">
              {STATS.map((stat) => (
                <li key={stat} className="flex items-center gap-2">
                  <span className="flex h-7 w-7 items-center justify-center rounded-full border-2 border-ink-soft bg-surface font-numeric text-sm font-bold">
                    {signed(sheet.stats[stat].total)}
                  </span>
                  <span className="pm-display font-bold uppercase">{STAT_NAMES[stat]}</span>
                </li>
              ))}
            </ul>
            <Title className="mt-2">{t("Fatigue")}</Title>
            <Checks label={t("Fatigue")} max={FATIGUE_MAX} filled={state.fatigue} shape="diamond" />
          </div>

          <div className="flex flex-col">
            <Title className="text-center">{t("Équilibre")}</Title>
            <div className="mt-2 flex items-center justify-between gap-1">
              <span className="pm-display max-w-20 text-center font-bold uppercase">
                {localize(first.name)}
              </span>
              <span className="pm-display max-w-20 text-center font-bold uppercase">
                {localize(second.name)}
              </span>
            </div>
            <div
              role="img"
              aria-label={t("Équilibre {0}, centre {1}", [
                signed(sheet.balance.value),
                signed(sheet.balance.center),
              ])}
              className="mt-1 grid grid-cols-7 gap-0.5 text-center"
            >
              {positions.map((position) => (
                <span key={position} className="flex flex-col items-center">
                  <span className="text-[0.55rem] tabular-nums">{signed(position)}</span>
                  <span
                    className={cx(
                      "my-0.5 inline-block h-4 w-4 rounded-full border bg-surface",
                      position === sheet.balance.center
                        ? "border-2 border-accent"
                        : "border-ink-soft",
                      position === sheet.balance.value && "bg-ink-soft",
                    )}
                  />
                  <span className="text-[0.55rem] tabular-nums">{signed(-position)}</span>
                </span>
              ))}
            </div>
            <p className="mt-1 flex justify-between text-[0.6rem] text-muted">
              <span>{t("{0} : {1}", [localize(first.name), signed(first.value)])}</span>
              <span>{t("{0} : {1}", [localize(second.name), signed(second.value)])}</span>
            </p>
            {sheet.balanceLost && (
              <p className="mt-1 text-center font-bold">{t("Équilibre perdu")}</p>
            )}
          </div>

          <div>
            <Title>{t("États")}</Title>
            <ul>
              {CONDITION_IDS.map((condition) => (
                <Tick
                  key={condition}
                  label={CONDITION_NAMES[condition]}
                  checked={state.conditions.includes(condition)}
                >
                  <strong className="pm-display uppercase">{CONDITION_NAMES[condition]}</strong>
                  <span className="block text-[0.6rem] text-muted">
                    {t("−2 pour {0}", [
                      CONDITIONS[condition].map((move) => BASIC_MOVE_NAMES[move]).join(t(" et ")),
                    ])}
                  </span>
                </Tick>
              ))}
            </ul>
          </div>
        </div>

        {/* Particularité du livret, puis ses manœuvres. */}
        <div className="grid grid-cols-[1fr_1.4fr] gap-4">
          <section>
            <Heading>
              {sheet.playbook ? localize(sheet.playbook.feature.name) : t("Particularité")}
            </Heading>
            {sheet.playbook?.feature.description && (
              <p className="mb-1 whitespace-pre-line text-ink-soft">
                {localize(sheet.playbook.feature.description)}
              </p>
            )}
            {character.feature.boxes.length > 0 && (
              <ul className="mb-1">
                {character.feature.boxes.map((box) => (
                  <li key={box.id} className="flex items-center justify-between gap-2 py-px">
                    {box.label}
                    <Checks label={box.label} max={box.max} filled={box.value} />
                  </li>
                ))}
              </ul>
            )}
            <Text value={character.feature.notes} blank={8} />
          </section>
          <section>
            <Heading>{t("Manœuvres")}</Heading>
            <div className="columns-2 gap-3">
              {(playbook?.moves ?? []).map((move) => (
                <Described
                  key={move.id}
                  name={
                    <span className="inline-flex items-baseline gap-1">
                      <Checks
                        label={localize(move.name)}
                        max={1}
                        filled={taken.has(`${playbookEntry?.id}:${move.id}`) ? 1 : 0}
                      />
                      <span className="pm-display uppercase">{localize(move.name)}</span>
                    </span>
                  }
                >
                  {localize(move.description)}
                </Described>
              ))}
              {otherMoves.map((move) => (
                <Described
                  key={`${move.playbookId}:${move.moveId}`}
                  name={
                    <span className="inline-flex items-baseline gap-1">
                      <Checks label={localize(move.name)} max={1} filled={1} />
                      <span className="pm-display uppercase">{localize(move.name)}</span>
                    </span>
                  }
                  detail={t("autre livret")}
                >
                  {localize(move.description)}
                </Described>
              ))}
            </div>
          </section>
        </div>
      </Paper>

      {/* ── Page 2 : le personnage, sa progression, ses techniques ── */}
      <Paper className="text-xs">
        <div className="grid grid-cols-[1fr_1.35fr] gap-4">
          <div className="flex flex-col gap-1.5">
            <Heading className="text-2xl">{t("Votre personnage")}</Heading>
            <div className="rounded-card border border-line-strong px-2 py-1">
              <p className="text-[0.6rem] font-bold tracking-wide uppercase">{t("Apparence")} :</p>
              <Text value={identity.look} blank={2} />
            </div>
            <Field label={t("Ville d'origine")} value={identity.hometown} />

            <Title className="mt-1 text-base">{t("Histoire")}</Title>
            {playbook && playbook.historyQuestions.length > 0 && (
              <ul className="list-disc pl-4 text-[0.65rem] text-ink-soft">
                {playbook.historyQuestions.map((question) => (
                  <li key={question}>{question}</li>
                ))}
              </ul>
            )}
            <Text value={identity.history} blank={4} />

            <Title className="mt-1 text-base">{t("Relations")}</Title>
            {playbook && playbook.connections.length > 0 && (
              <ul className="flex flex-col gap-1 text-[0.65rem] text-ink-soft">
                {playbook.connections.map((connection) => (
                  <li key={connection} className="rounded-card border border-line-strong px-2 py-1">
                    {connection}
                  </li>
                ))}
              </ul>
            )}
            <Text value={identity.connections} blank={2} />

            <Title className="mt-1 text-center text-base">
              {t("Moment d'équilibre")}
              <span className="ml-1 text-[0.6rem] font-normal text-muted">
                {sheet.moment.available
                  ? t("débloqué")
                  : state.momentsUsed > 0
                    ? t("utilisé")
                    : t("verrouillé")}
              </span>
            </Title>
            <div className="rounded-card border-2 border-accent bg-surface-2 px-2 py-1.5 text-ink-soft">
              {playbook?.momentOfBalance ? (
                <p className="whitespace-pre-line">{localize(playbook.momentOfBalance)}</p>
              ) : (
                <Lines count={3} />
              )}
            </div>

            <Title className="mt-1 text-base">{t("Éliminer les états")}</Title>
            <ul className="list-disc pl-4 text-[0.65rem]">
              {CONDITION_IDS.map((condition) => (
                <li key={condition}>
                  <strong>{CONDITION_NAMES[condition]}</strong>, {CONDITION_CLEARING[condition]}.
                </li>
              ))}
            </ul>

            <Title className="mt-1 flex items-center gap-2 text-base">
              {t("Progression")}
              <Checks
                label={t("Cases de progression")}
                max={GROWTH_PER_ADVANCEMENT}
                filled={state.growth}
              />
            </Title>
            <ul className="list-disc pl-4 text-[0.65rem]">
              {questions.map((question) => (
                <li key={question}>{question}</li>
              ))}
            </ul>
            <p className="pm-display mt-1 font-bold text-accent">{t("Évolutions")}</p>
            <ul className="text-[0.65rem]">
              {ADVANCEMENTS.map((kind) => {
                const limit = ADVANCEMENT_LIMITS[kind];
                const count = takenCount(kind);
                return (
                  <li key={kind} className="flex items-center justify-between gap-2 py-px">
                    <span>{ADVANCEMENT_NAMES[kind]}</span>
                    {limit ? (
                      <Checks label={ADVANCEMENT_NAMES[kind]} max={limit} filled={count} />
                    ) : (
                      count > 0 && <span className="tabular-nums">×{count}</span>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>

          <div className="flex flex-col gap-2">
            <Heading className="text-2xl">{t("Techniques de combat")}</Heading>
            {/* Bonus du test de posture pour chaque approche. */}
            <ul className="grid grid-cols-3 gap-1 text-center text-[0.6rem]">
              {sheet.approaches.map(({ approach, bonus }) => (
                <li key={approach} className="rounded-card border border-line-strong px-1 py-0.5">
                  <span className="block font-bold">{APPROACH_NAMES[approach]}</span>
                  <span className="font-numeric text-sm font-bold">{signed(bonus.total)}</span>
                </li>
              ))}
            </ul>
            {Array.from(
              { length: Math.max(TECHNIQUE_SLOTS, sheet.techniques.length) },
              (_, index) => {
                const technique = sheet.techniques[index];
                return (
                  <section key={index} className="break-inside-avoid">
                    <div className="flex items-baseline gap-2 border-b border-line-strong">
                      <span className="pm-display font-bold uppercase">{t("Nom")} :</span>
                      <span className="pm-display flex-1 font-bold">
                        {technique && localize(technique.name)}
                      </span>
                      {MASTERY_LEVELS.map((level) => (
                        <Mastery
                          key={level}
                          letter={MASTERY_NAMES[level].charAt(0)}
                          label={MASTERY_NAMES[level]}
                          checked={
                            technique !== undefined &&
                            MASTERY_LEVELS.indexOf(technique.mastery) >=
                              MASTERY_LEVELS.indexOf(level)
                          }
                        />
                      ))}
                    </div>
                    <ul className="flex gap-3 text-[0.55rem] font-bold uppercase">
                      {APPROACH_IDS.map((approach) => (
                        <Tick
                          key={approach}
                          label={APPROACH_NAMES[approach]}
                          checked={technique?.approach === approach}
                        >
                          {APPROACH_NAMES[approach]}
                        </Tick>
                      ))}
                    </ul>
                    <div className="min-h-14 rounded-card border border-line-strong px-2 py-1 text-[0.65rem] whitespace-pre-line text-ink-soft">
                      {technique && localize(technique.description)}
                    </div>
                  </section>
                );
              },
            )}
            <p className="text-[0.55rem] text-muted">
              {MASTERY_LEVELS.map(
                (level) => `${MASTERY_NAMES[level].charAt(0)} : ${MASTERY_NAMES[level]}`,
              ).join(" · ")}
            </p>
          </div>
        </div>
      </Paper>
    </>
  );
}

/** Fiche Avatar Legends à imprimer. `loaded` vient de `loadAvatarSheet`. */
export function AvatarPrint({ loaded }: { loaded: unknown }) {
  return <AvatarPrintSheet {...(loaded as Loaded)} />;
}
