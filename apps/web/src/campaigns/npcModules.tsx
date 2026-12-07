/**
 * PNJ de campagne, système par système : le bloc de statistiques, l'état en
 * partie que le MJ modifie, et le résumé d'une ligne de cet état.
 *
 * Le bloc reprend l'affichage des modèles du workshop ; l'état ne garde que ce
 * qui change pendant la partie (voir `npc.ts` dans chaque paquet de système).
 */
import { useState } from "react";
import {
  BALANCE_LIMIT,
  type EntryOf as AvatarEntryOf,
  type NpcState as AvatarState,
} from "@polymorphe/avatar";
import type { EntryOf as CprEntryOf, NpcState as CprState } from "@polymorphe/cpr";
import type { NpcState as Dnd5eState } from "@polymorphe/dnd5e";
import { NPC_RANK_NAMES } from "../avatar/labels.ts";
import type { NpcModule } from "../systems/types.ts";
import { t } from "../translate.ts";
import { Button, CommitInput, CommitNumber, cx, Pips, Select } from "../ui.tsx";
import { AvatarNpcBlock, conditionName } from "../workshop/avatar.tsx";
import { CprNpcBlock } from "../workshop/cpr.tsx";
import { CONDITIONS, StatBlock, type MonsterData } from "../workshop/monsters.tsx";

type CprNpc = CprEntryOf<"npc">["data"];
type AvatarNpc = AvatarEntryOf<"npc">["data"];

/** Borne une valeur entre `min` et `max`. */
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

// ── Éléments communs ──

/**
 * Points de vie : la valeur actuelle, modifiable, et un montant à retirer
 * (dégâts) ou à rendre (soins). Le système décide de l'effet des dégâts.
 */
function HitPoints({
  label,
  value,
  max,
  onSet,
  onDamage,
  onHeal,
}: {
  label: string;
  value: number;
  max: number;
  onSet(value: number): void;
  onDamage(amount: number): void;
  onHeal(amount: number): void;
}) {
  const [amount, setAmount] = useState("");
  const parsed = Number.parseInt(amount, 10);
  const valid = Number.isFinite(parsed) && parsed > 0;
  const apply = (action: (amount: number) => void) => {
    if (!valid) return;
    action(parsed);
    setAmount("");
  };

  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="font-medium">{label}</span>
      <CommitNumber
        aria-label={label}
        value={value}
        min={0}
        max={max}
        onCommit={(next) => onSet(clamp(next, 0, max))}
      />
      <span className="text-muted">{t("sur {0}", [max])}</span>
      <input
        type="number"
        min={1}
        inputMode="numeric"
        aria-label={t("Montant des dégâts ou des soins")}
        placeholder={t("Montant")}
        value={amount}
        onChange={(event) => setAmount(event.target.value)}
        className="w-20 rounded-field border border-line-strong bg-surface px-2 py-1 text-right tabular-nums focus:border-focus focus:outline-none"
      />
      <Button disabled={!valid} onClick={() => apply(onDamage)}>
        {t("Dégâts")}
      </Button>
      <Button disabled={!valid} onClick={() => apply(onHeal)}>
        {t("Soins")}
      </Button>
    </div>
  );
}

/** Boutons à bascule : les états subis, parmi ceux proposés. */
function Toggles({
  label,
  options,
  chosen,
  onChange,
}: {
  label: string;
  options: readonly { value: string; label: string }[];
  chosen: readonly string[];
  onChange(chosen: string[]): void;
}) {
  const toggle = (value: string) =>
    onChange(
      chosen.includes(value) ? chosen.filter((other) => other !== value) : [...chosen, value],
    );
  return (
    <fieldset className="flex flex-wrap items-center gap-1">
      <legend className="mb-1 font-medium">{label}</legend>
      {options.map((option) => {
        const on = chosen.includes(option.value);
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={on}
            onClick={() => toggle(option.value)}
            className={cx(
              "rounded-control border px-2 py-0.5 text-xs transition-colors",
              on
                ? "border-accent bg-accent text-on-accent"
                : "border-line-strong bg-surface hover:bg-surface-2",
            )}
          >
            {option.label}
          </button>
        );
      })}
    </fieldset>
  );
}

// ── D&D 5e ──

/** Nom d'un état de D&D : traduit pour ceux du jeu, tel quel sinon. */
const dndCondition = (condition: string) => CONDITIONS[condition] ?? condition;

function Dnd5eState({
  data,
  state,
  onChange,
}: {
  data: unknown;
  state: unknown;
  onChange(state: unknown): void;
}) {
  const monster = data as MonsterData;
  const current = state as Dnd5eState;
  const max = monster.hitPoints.average;
  const set = (changes: Partial<Dnd5eState>) => onChange({ ...current, ...changes });
  // Les états inventés par le MJ s'ajoutent aux boutons, pour pouvoir les retirer.
  const custom = current.conditions.filter((condition) => !(condition in CONDITIONS));
  const options = [...Object.keys(CONDITIONS), ...custom].map((value) => ({
    value,
    label: dndCondition(value),
  }));

  return (
    <div className="flex flex-col gap-3 text-sm">
      <HitPoints
        label={t("PV")}
        value={current.hp}
        max={max}
        onSet={(hp) => set({ hp })}
        // Les points de vie temporaires partent en premier.
        onDamage={(amount) => {
          const absorbed = Math.min(current.tempHp, amount);
          set({
            tempHp: current.tempHp - absorbed,
            hp: Math.max(0, current.hp - amount + absorbed),
          });
        }}
        onHeal={(amount) => set({ hp: Math.min(max, current.hp + amount) })}
      />
      <label className="flex items-center gap-2">
        <span className="font-medium">{t("PV temporaires")}</span>
        <CommitNumber
          aria-label={t("PV temporaires")}
          value={current.tempHp}
          min={0}
          onCommit={(tempHp) => set({ tempHp: Math.max(0, tempHp) })}
        />
      </label>
      <Toggles
        label={t("États")}
        options={options}
        chosen={current.conditions}
        onChange={(conditions) => set({ conditions })}
      />
      <CommitInput
        aria-label={t("Autre état")}
        placeholder={t("Autre état, puis Entrée")}
        value=""
        onCommit={(text) => {
          const condition = text.trim();
          if (condition && !current.conditions.includes(condition)) {
            set({ conditions: [...current.conditions, condition] });
          }
        }}
      />
    </div>
  );
}

export const dnd5eNpcs: NpcModule = {
  type: "monster",
  Block: ({ data }) => <StatBlock data={data as MonsterData} />,
  State: Dnd5eState,
  summary(data, state) {
    const { hitPoints } = data as MonsterData;
    const current = state as Dnd5eState;
    return [
      t("PV {0}/{1}", [current.hp, hitPoints.average]),
      ...(current.tempHp > 0 ? [t("{0} PV temporaires", [current.tempHp])] : []),
      ...current.conditions.map(dndCondition),
    ].join(" · ");
  },
};

// ── Cyberpunk RED ──

/** Seuil des blessures graves : sous la moitié des PS, arrondie au supérieur. */
const seriousThreshold = (max: number) => Math.ceil(max / 2);

/** Gravité des blessures d'un PNJ, s'il est blessé gravement ou mortellement. */
function woundOf(hp: number, max: number): string | undefined {
  if (hp < 1) return t("Mortellement blessé");
  if (hp < seriousThreshold(max)) return t("Grièvement blessé");
  return undefined;
}

function CprState({
  data,
  state,
  onChange,
}: {
  data: unknown;
  state: unknown;
  onChange(state: unknown): void;
}) {
  const npc = data as CprNpc;
  const current = state as CprState;
  const set = (changes: Partial<CprState>) => onChange({ ...current, ...changes });
  const wound = woundOf(current.hp, npc.hitPoints);
  const setSp = (location: "head" | "body", value: number) =>
    set({ sp: { ...current.sp, [location]: clamp(value, 0, npc.armor[location]) } });

  return (
    <div className="flex flex-col gap-3 text-sm">
      <HitPoints
        label={t("PS")}
        value={current.hp}
        max={npc.hitPoints}
        onSet={(hp) => set({ hp })}
        onDamage={(amount) => set({ hp: Math.max(0, current.hp - amount) })}
        onHeal={(amount) => set({ hp: Math.min(npc.hitPoints, current.hp + amount) })}
      />
      {wound && <p className="font-medium text-danger">{wound}</p>}
      {(["head", "body"] as const).map((location) => {
        const label = location === "head" ? t("PA de la tête") : t("PA du corps");
        return (
          <div key={location} className="flex flex-wrap items-center gap-2">
            <span className="font-medium">{label}</span>
            <CommitNumber
              aria-label={label}
              value={current.sp[location]}
              min={0}
              max={npc.armor[location]}
              onCommit={(value) => setSp(location, value)}
            />
            <span className="text-muted">{t("sur {0}", [npc.armor[location]])}</span>
            {/* Un tir qui traverse l'armure lui retire un point. */}
            <Button
              disabled={current.sp[location] === 0}
              onClick={() => setSp(location, current.sp[location] - 1)}
            >
              {t("Usure −1")}
            </Button>
          </div>
        );
      })}
    </div>
  );
}

export const cprNpcs: NpcModule = {
  type: "npc",
  Block: ({ data }) => <CprNpcBlock data={data as CprNpc} />,
  State: CprState,
  summary(data, state) {
    const npc = data as CprNpc;
    const current = state as CprState;
    const wound = woundOf(current.hp, npc.hitPoints);
    return [
      t("PS {0}/{1}", [current.hp, npc.hitPoints]),
      t("PA {0}/{1}", [current.sp.head, current.sp.body]),
      ...(wound ? [wound] : []),
    ].join(" · ");
  },
};

// ── Avatar Legends ──

/** Équilibre signé : « +1 », « 0 », « −2 ». */
const signed = (value: number) => (value > 0 ? `+${value}` : value < 0 ? `−${-value}` : "0");

function AvatarState({
  data,
  state,
  onChange,
}: {
  data: unknown;
  state: unknown;
  onChange(state: unknown): void;
}) {
  const npc = data as AvatarNpc;
  const current = state as AvatarState;
  const set = (changes: Partial<AvatarState>) => onChange({ ...current, ...changes });
  const balances = Array.from(
    { length: BALANCE_LIMIT * 2 + 1 },
    (_, index) => index - BALANCE_LIMIT,
  );

  return (
    <div className="flex flex-col gap-3 text-sm">
      {npc.fatigue > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-medium">{t("Fatigue")}</span>
          <Pips
            max={npc.fatigue}
            used={current.fatigue}
            label={t("Fatigue")}
            onSpend={() => set({ fatigue: Math.min(npc.fatigue, current.fatigue + 1) })}
            onRestore={() => set({ fatigue: Math.max(0, current.fatigue - 1) })}
          />
          <span className="text-muted">{t("{0} sur {1}", [current.fatigue, npc.fatigue])}</span>
        </div>
      )}
      {npc.conditions.length > 0 && (
        <Toggles
          label={t("États")}
          options={npc.conditions.map((value) => ({ value, label: conditionName(value) }))}
          chosen={current.conditions}
          onChange={(conditions) => set({ conditions })}
        />
      )}
      <label className="flex items-center gap-2">
        <span className="font-medium">{t("Équilibre")}</span>
        <Select
          aria-label={t("Équilibre")}
          value={String(current.balance)}
          onChange={(value) => set({ balance: Number(value) })}
          options={balances.map((value) => ({ value: String(value), label: signed(value) }))}
        />
        {npc.principle && <span className="text-muted">{npc.principle}</span>}
      </label>
    </div>
  );
}

export const avatarNpcs: NpcModule = {
  type: "npc",
  Block: ({ data }) => <AvatarNpcBlock data={data as AvatarNpc} />,
  State: AvatarState,
  summary(data, state) {
    const npc = data as AvatarNpc;
    const current = state as AvatarState;
    return [
      NPC_RANK_NAMES[npc.rank],
      ...(npc.fatigue > 0 ? [t("Fatigue {0}/{1}", [current.fatigue, npc.fatigue])] : []),
      t("Équilibre {0}", [signed(current.balance)]),
      ...current.conditions.map(conditionName),
    ].join(" · ");
  },
};
