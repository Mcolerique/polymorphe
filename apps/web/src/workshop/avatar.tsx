/**
 * Le workshop d'Avatar Legends : livrets (avec leurs manœuvres), techniques
 * de combat et modèles de PNJ. Aucun contenu des livres n'est livré : tout se
 * saisit ici, ou s'importe depuis un pack local.
 */
import type { LocalizedText } from "@polymorphe/core";
import type { AvatarContentEntry } from "@polymorphe/avatar";
import {
  APPROACH_IDS,
  BALANCE_LIMIT,
  CONDITION_IDS,
  NPC_RANKS,
  STATS,
  TRAININGS,
  type Condition,
  type EntryOf,
  type NpcRank,
  type Stat,
} from "@polymorphe/avatar";
import {
  APPROACH_NAMES,
  CONDITION_NAMES,
  NPC_RANK_NAMES,
  STAT_NAMES,
  TRAINING_NAMES,
} from "../avatar/labels.ts";
import type { WorkshopEntry } from "../api.ts";
import { loadContent } from "../content.ts";
import { EntryPicker } from "../sheet/EntryPicker.tsx";
import { localize } from "../i18n.ts";
import type { WorkshopModule } from "../systems/types.ts";
import { Button, Select } from "../ui.tsx";
import { field, frenchText, NumberField, Row, TextArea } from "./editors.tsx";
import { t } from "../translate.ts";

type PlaybookData = EntryOf<"playbook">["data"];
type TechniqueData = EntryOf<"technique">["data"];
type NpcData = EntryOf<"npc">["data"];
type TechniqueEntry = EntryOf<"technique">;
/** Ce que les éditeurs chargent : les techniques du workshop, pour les PNJ. */
type Options = { techniques: TechniqueEntry[] };
type MoveData = PlaybookData["moves"][number];

/** Champ texte court, rangé dans les deux langues. */
function TextField({
  value,
  onChange,
  label,
  placeholder,
  className = "w-64",
}: {
  value: LocalizedText | undefined;
  onChange(value: LocalizedText): void;
  label: string;
  placeholder?: string;
  className?: string;
}) {
  return (
    <input
      aria-label={label}
      placeholder={placeholder}
      className={`${field} ${className}`}
      value={localize(value)}
      onChange={(event) => onChange(frenchText(event.target.value))}
    />
  );
}

/** Une liste de textes, un par ligne. */
function LinesField({
  value,
  onChange,
  label,
  placeholder,
}: {
  value: string[];
  onChange(value: string[]): void;
  label: string;
  placeholder?: string;
}) {
  return (
    <textarea
      aria-label={label}
      placeholder={placeholder}
      rows={Math.max(3, value.length + 1)}
      className={`${field} w-full`}
      value={value.join("\n")}
      onChange={(event) => onChange(event.target.value.split("\n"))}
    />
  );
}

/** Retire les lignes vides d'une liste saisie ligne par ligne. */
const cleanLines = (lines: string[]) => lines.map((line) => line.trim()).filter(Boolean);

// ── Livrets ──

/** Le bonus de caractéristique d'une manœuvre, s'il y en a un. */
function statBonusOf(move: MoveData): { stat: Stat; value: number } | undefined {
  const effect = move.effects.find(
    (candidate) => candidate.type === "bonus" && candidate.target.startsWith("stat:"),
  );
  if (effect?.type !== "bonus") return undefined;
  return { stat: effect.target.slice("stat:".length) as Stat, value: Number(effect.value) || 0 };
}

/** Une manœuvre du livret : nom, texte, et éventuel +1 à une caractéristique. */
function MoveEditor({
  move,
  onChange,
  onRemove,
}: {
  move: MoveData;
  onChange(move: MoveData): void;
  onRemove(): void;
}) {
  const bonus = statBonusOf(move);
  // Les autres effets (importés d'un pack) sont gardés tels quels.
  const others = move.effects.filter(
    (effect) => !(effect.type === "bonus" && effect.target.startsWith("stat:")),
  );
  const setBonus = (next?: { stat: Stat; value: number }) =>
    onChange({
      ...move,
      effects: [
        ...others,
        ...(next
          ? [{ type: "bonus" as const, target: `stat:${next.stat}`, value: String(next.value) }]
          : []),
      ],
    });
  return (
    <div className="flex flex-col gap-2 rounded-card border border-line p-2">
      <div className="flex items-center gap-2">
        <TextField
          label={t("Nom de la manœuvre")}
          className="min-w-0 flex-1"
          value={move.name}
          onChange={(name) => onChange({ ...move, name })}
        />
        <Button variant="ghost" aria-label={t("Retirer cette manœuvre")} onClick={onRemove}>
          {t("Retirer")}
        </Button>
      </div>
      <TextArea
        label={t("Texte de la manœuvre")}
        rows={3}
        value={move.description}
        onChange={(description) =>
          onChange(description ? { ...move, description } : { ...move, description: undefined })
        }
      />
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="text-ink-soft">{t("Bonus de caractéristique")}</span>
        <Select
          aria-label={t("Caractéristique augmentée par la manœuvre")}
          placeholder={t("Aucun")}
          value={bonus?.stat ?? ""}
          onChange={(stat) =>
            setBonus(stat ? { stat: stat as Stat, value: bonus?.value ?? 1 } : undefined)
          }
          options={STATS.map((stat) => ({ value: stat, label: STAT_NAMES[stat] }))}
        />
        {bonus && (
          <NumberField
            label={t("Valeur du bonus")}
            className="w-16"
            value={bonus.value}
            onChange={(value) => setBonus({ stat: bonus.stat, value: value ?? 1 })}
          />
        )}
      </div>
    </div>
  );
}

function PlaybookEditor({
  data,
  onChange,
}: {
  data: PlaybookData;
  onChange(data: PlaybookData): void;
}) {
  const set = (changes: Partial<PlaybookData>) => onChange({ ...data, ...changes });
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-1 text-sm">
        <span className="text-ink-soft">{t("Caractéristiques de départ")}</span>
        <div className="flex flex-wrap gap-3">
          {STATS.map((stat) => (
            <label key={stat} className="flex items-center gap-1">
              {STAT_NAMES[stat]}
              <NumberField
                label={t("{0} de départ", [STAT_NAMES[stat]])}
                min={-1}
                className="w-16"
                value={data.stats[stat]}
                onChange={(value) => set({ stats: { ...data.stats, [stat]: value ?? 0 } })}
              />
            </label>
          ))}
        </div>
      </div>
      <Row label={t("Principes")}>
        <TextField
          label={t("Premier principe")}
          placeholder={t("Retenue")}
          className="w-40"
          value={data.principles[0]}
          onChange={(first) => set({ principles: [first, data.principles[1]] })}
        />
        <span className="text-muted">{t("contre")}</span>
        <TextField
          label={t("Second principe")}
          placeholder={t("Résultats")}
          className="w-40"
          value={data.principles[1]}
          onChange={(second) => set({ principles: [data.principles[0], second] })}
        />
      </Row>
      <Row label={t("Particularité")}>
        <TextField
          label={t("Nom de la particularité")}
          placeholder={t("Le point de repère")}
          value={data.feature.name}
          onChange={(name) => set({ feature: { ...data.feature, name } })}
        />
      </Row>
      <TextArea
        label={t("Texte de la particularité")}
        rows={4}
        value={data.feature.description}
        onChange={(description) =>
          set({
            feature: description ? { ...data.feature, description } : { name: data.feature.name },
          })
        }
      />

      <div className="flex flex-col gap-2 text-sm">
        <span className="text-ink-soft">{t("Manœuvres du livret")}</span>
        {data.moves.map((move, index) => (
          <MoveEditor
            key={move.id}
            move={move}
            onChange={(next) =>
              set({ moves: data.moves.map((m, at) => (at === index ? next : m)) })
            }
            onRemove={() => set({ moves: data.moves.filter((_, at) => at !== index) })}
          />
        ))}
        <Button
          className="self-start"
          onClick={() =>
            set({
              moves: [
                ...data.moves,
                // L'identifiant reste stable même si le nom change : les fiches s'y réfèrent.
                { id: crypto.randomUUID().slice(0, 8), name: frenchText(""), effects: [] },
              ],
            })
          }
        >
          {t("Ajouter une manœuvre")}
        </Button>
      </div>

      <div className="flex flex-col gap-1 text-sm">
        <span className="text-ink-soft">{t("Attitudes proposées (une par ligne)")}</span>
        <LinesField
          label={t("Attitudes proposées")}
          value={data.demeanors}
          onChange={(demeanors) => set({ demeanors })}
        />
      </div>
      <div className="flex flex-col gap-1 text-sm">
        <span className="text-ink-soft">{t("Questions d'histoire (une par ligne)")}</span>
        <LinesField
          label={t("Questions d'histoire")}
          value={data.historyQuestions}
          onChange={(historyQuestions) => set({ historyQuestions })}
        />
      </div>
      <div className="flex flex-col gap-1 text-sm">
        <span className="text-ink-soft">{t("Relations (une par ligne)")}</span>
        <LinesField
          label={t("Relations")}
          value={data.connections}
          onChange={(connections) => set({ connections })}
        />
      </div>
      <div className="flex flex-col gap-1 text-sm">
        <span className="text-ink-soft">{t("Moment d'équilibre")}</span>
        <TextArea
          label={t("Moment d'équilibre")}
          rows={3}
          value={data.momentOfBalance}
          onChange={(momentOfBalance) => set({ momentOfBalance })}
        />
      </div>
      <Row label={t("Question de progression")}>
        <TextField
          label={t("Question de progression du livret")}
          className="min-w-0 flex-1"
          value={data.growthQuestion}
          onChange={(growthQuestion) => set({ growthQuestion })}
        />
      </Row>
      <div className="flex flex-col gap-1 text-sm">
        <span className="text-ink-soft">{t("Description")}</span>
        <TextArea
          label={t("Description du livret")}
          value={data.description}
          onChange={(description) => set({ description })}
        />
      </div>
    </div>
  );
}

// ── Techniques ──

function TechniqueEditor({
  data,
  onChange,
}: {
  data: TechniqueData;
  onChange(data: TechniqueData): void;
}) {
  const set = (changes: Partial<TechniqueData>) => onChange({ ...data, ...changes });
  return (
    <div className="flex flex-col gap-3">
      <Row label={t("Approche")}>
        <Select
          aria-label={t("Approche")}
          value={data.approach}
          onChange={(approach) => set({ approach: approach as TechniqueData["approach"] })}
          options={APPROACH_IDS.map((approach) => ({
            value: approach,
            label: APPROACH_NAMES[approach],
          }))}
        />
      </Row>
      <Row label={t("Entraînement")}>
        <Select
          aria-label={t("Entraînement")}
          value={data.training}
          onChange={(training) => set({ training: training as TechniqueData["training"] })}
          options={[...TRAININGS, "universal" as const, "group" as const].map((training) => ({
            value: training,
            label: TRAINING_NAMES[training],
          }))}
        />
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={data.rare}
            onChange={(event) => set({ rare: event.target.checked })}
          />
          {t("Technique rare")}
        </label>
      </Row>
      <div className="flex flex-col gap-1 text-sm">
        <span className="text-ink-soft">{t("Description")}</span>
        <TextArea
          label={t("Description de la technique")}
          value={data.description}
          onChange={(description) => set({ description })}
        />
      </div>
    </div>
  );
}

// ── PNJ ──

/** Fatigue proposée selon le rang, quand le MJ en change. */
const RANK_FATIGUE: Record<NpcRank, number> = { minor: 3, major: 5, master: 10 };

/** L'état est-il l'un des cinq du jeu (sinon, le MJ l'a inventé) ? */
const isStandardCondition = (condition: string): condition is Condition =>
  (CONDITION_IDS as readonly string[]).includes(condition);

/** Nom affiché d'un état : traduit pour les cinq du jeu, tel quel sinon. */
export const conditionName = (condition: string) =>
  isStandardCondition(condition) ? CONDITION_NAMES[condition] : condition;

function NpcEditor({
  data,
  onChange,
  options,
}: {
  data: NpcData;
  onChange(data: NpcData): void;
  options: Options;
}) {
  const set = (changes: Partial<NpcData>) => onChange({ ...data, ...changes });
  // Les cinq états du jeu se cochent ; les autres se saisissent ligne par ligne.
  const standard = data.conditions.filter(isStandardCondition);
  const custom = data.conditions.filter((condition) => !isStandardCondition(condition));
  const setConditions = (checked: string[], lines: string[]) =>
    set({ conditions: [...checked, ...lines] });
  const setTechnique = (index: number, changes: Partial<NpcData["techniques"][number]>) =>
    set({
      techniques: data.techniques.map((technique, i) =>
        i === index ? { ...technique, ...changes } : technique,
      ),
    });
  return (
    <div className="flex flex-col gap-3">
      <Row label={t("Rang")}>
        <Select
          aria-label={t("Rang")}
          value={data.rank}
          onChange={(rank) =>
            set({ rank: rank as NpcRank, fatigue: RANK_FATIGUE[rank as NpcRank] })
          }
          options={NPC_RANKS.map((rank) => ({ value: rank, label: NPC_RANK_NAMES[rank] }))}
        />
      </Row>
      <Row label={t("Principe")}>
        <input
          aria-label={t("Principe")}
          className={`${field} w-64`}
          value={data.principle ?? ""}
          onChange={(event) => set({ principle: event.target.value || undefined })}
        />
      </Row>
      <Row label={t("Motivation")}>
        <input
          aria-label={t("Motivation")}
          placeholder={t("Ce que veut le PNJ, en une phrase")}
          className={`${field} min-w-0 flex-1`}
          value={data.drive ?? ""}
          onChange={(event) => set({ drive: event.target.value || undefined })}
        />
      </Row>
      <Row label={t("Fatigue")}>
        <NumberField
          label={t("Cases de fatigue")}
          value={data.fatigue}
          min={0}
          max={20}
          onChange={(fatigue) => set({ fatigue: fatigue ?? 0 })}
        />
      </Row>
      <Row label={t("Équilibre")}>
        <NumberField
          label={t("Équilibre de départ")}
          value={data.balance}
          min={-BALANCE_LIMIT}
          max={BALANCE_LIMIT}
          onChange={(balance) => set({ balance: balance ?? 0 })}
        />
      </Row>
      <fieldset className="flex flex-col gap-1 text-sm">
        <legend className="mb-1 text-ink-soft">{t("États")}</legend>
        <div className="flex flex-wrap gap-x-4 gap-y-1">
          {CONDITION_IDS.map((condition) => (
            <label key={condition} className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={standard.includes(condition)}
                onChange={(event) =>
                  setConditions(
                    event.target.checked
                      ? CONDITION_IDS.filter((id) => id === condition || standard.includes(id))
                      : standard.filter((id) => id !== condition),
                    custom,
                  )
                }
              />
              {CONDITION_NAMES[condition]}
            </label>
          ))}
        </div>
        <span className="mt-1 text-ink-soft">{t("États propres au PNJ (un par ligne)")}</span>
        <LinesField
          label={t("États propres au PNJ")}
          placeholder={t("Humilié, Désespéré…")}
          value={custom}
          onChange={(lines) => setConditions(standard, lines)}
        />
      </fieldset>
      <div className="flex flex-col gap-2 text-sm">
        <span className="text-ink-soft">{t("Techniques")}</span>
        {data.techniques.map((technique, index) => (
          <div key={index} className="flex flex-col gap-1 rounded-card border border-line p-2">
            <div className="flex flex-wrap items-center gap-2">
              <input
                aria-label={t("Nom de la technique {0}", [index + 1])}
                placeholder={t("Nom de la technique")}
                className={`${field} min-w-0 flex-1`}
                value={technique.name}
                onChange={(event) => setTechnique(index, { name: event.target.value })}
              />
              <Select
                aria-label={t("Approche de la technique {0}", [index + 1])}
                value={technique.approach ?? ""}
                onChange={(approach) =>
                  setTechnique(index, {
                    approach: (approach || undefined) as NpcData["techniques"][number]["approach"],
                  })
                }
                options={[
                  { value: "", label: t("Sans approche") },
                  ...APPROACH_IDS.map((approach) => ({
                    value: approach,
                    label: APPROACH_NAMES[approach],
                  })),
                ]}
              />
              <Button
                variant="ghost"
                onClick={() => set({ techniques: data.techniques.filter((_, i) => i !== index) })}
              >
                {t("Retirer")}
              </Button>
            </div>
            <textarea
              aria-label={t("Effet de la technique {0}", [index + 1])}
              placeholder={t("Effet")}
              rows={2}
              className={`${field} w-full`}
              value={technique.description ?? ""}
              onChange={(event) =>
                setTechnique(index, { description: event.target.value || undefined })
              }
            />
          </div>
        ))}
        <div>
          <Button onClick={() => set({ techniques: [...data.techniques, { name: "" }] })}>
            {t("Créer une technique pour ce PNJ")}
          </Button>
        </div>
        <EntryPicker
          entries={options.techniques}
          placeholder={t("Chercher une technique du workshop")}
          action={t("Reprendre")}
          detail={(entry) => APPROACH_NAMES[entry.data.approach]}
          onPick={(entry) =>
            set({
              techniques: [
                ...data.techniques,
                {
                  name: localize(entry.name),
                  approach: entry.data.approach,
                  ...(entry.data.description && {
                    description: localize(entry.data.description),
                  }),
                },
              ],
            })
          }
        />
      </div>
      <div className="flex flex-col gap-1 text-sm">
        <span className="text-ink-soft">{t("Description")}</span>
        <TextArea
          label={t("Description du PNJ")}
          value={data.description}
          onChange={(description) => set({ description })}
        />
      </div>
    </div>
  );
}

/** Le bloc d'un PNJ : rang, principe, fatigue, états et techniques. */
export function AvatarNpcBlock({ data }: { data: NpcData }) {
  return (
    <>
      <p className="text-sm text-ink-soft">
        {[
          NPC_RANK_NAMES[data.rank],
          t("Fatigue {0}", [data.fatigue]),
          t("Équilibre {0}{1}", [data.balance > 0 ? "+" : "", data.balance]),
        ].join(" · ")}
      </p>
      {data.principle && <p className="text-sm">{t("Principe : {0}", [data.principle])}</p>}
      {data.drive && <p className="text-sm">{t("Motivation : {0}", [data.drive])}</p>}
      {data.conditions.length > 0 && (
        <p className="text-sm">
          {t("États : {0}", [data.conditions.map(conditionName).join(", ")])}
        </p>
      )}
      {data.description && (
        <p className="mt-2 text-sm whitespace-pre-line text-ink-soft">
          {localize(data.description)}
        </p>
      )}
      {data.techniques.length > 0 && (
        <>
          <p className="mt-3 text-sm font-medium">{t("Techniques")}</p>
          <ul className="flex flex-col gap-2 text-sm">
            {data.techniques.map((technique, index) => (
              <li key={index}>
                <span className="font-medium">{technique.name}</span>
                {technique.approach && (
                  <span className="text-ink-soft"> · {APPROACH_NAMES[technique.approach]}</span>
                )}
                {technique.description && (
                  <span className="block whitespace-pre-line text-ink-soft">
                    {technique.description}
                  </span>
                )}
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}

// ── Affichage ──

function Details({ entry }: { entry: WorkshopEntry }) {
  if (entry.type === "npc") return <AvatarNpcBlock data={entry.data as NpcData} />;
  if (entry.type === "technique") {
    const data = entry.data as TechniqueData;
    return (
      <>
        <p className="text-sm text-ink-soft">
          {APPROACH_NAMES[data.approach]} · {TRAINING_NAMES[data.training]}
          {data.rare && t(" · rare")}
        </p>
        {data.description && (
          <p className="mt-2 text-sm whitespace-pre-line text-ink-soft">
            {localize(data.description)}
          </p>
        )}
      </>
    );
  }
  const data = entry.data as PlaybookData;
  return (
    <>
      <p className="text-sm text-ink-soft">
        {STATS.map(
          (stat) => `${STAT_NAMES[stat]} ${data.stats[stat] > 0 ? "+" : ""}${data.stats[stat]}`,
        ).join(" · ")}
      </p>
      <p className="text-sm">
        {t("Principes :")} {localize(data.principles[0])} {t("contre")}{" "}
        {localize(data.principles[1])}
      </p>
      {data.description && (
        <p className="mt-2 text-sm whitespace-pre-line text-ink-soft">
          {localize(data.description)}
        </p>
      )}
      <p className="mt-3 text-sm font-medium">{localize(data.feature.name)}</p>
      {data.feature.description && (
        <p className="text-sm whitespace-pre-line text-ink-soft">
          {localize(data.feature.description)}
        </p>
      )}
      {data.moves.length > 0 && (
        <>
          <p className="mt-3 text-sm font-medium">{t("Manœuvres")}</p>
          <ul className="flex flex-col gap-2 text-sm">
            {data.moves.map((move) => (
              <li key={move.id}>
                <span className="font-medium">{localize(move.name)}</span>
                {move.description && (
                  <span className="block whitespace-pre-line text-ink-soft">
                    {localize(move.description)}
                  </span>
                )}
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}

// ── Module ──

function Editor({
  type,
  data,
  onChange,
  options,
}: {
  type: string;
  data: unknown;
  onChange(data: unknown): void;
  options: unknown;
}) {
  if (type === "technique") {
    return <TechniqueEditor data={data as TechniqueData} onChange={onChange} />;
  }
  if (type === "npc") {
    return <NpcEditor data={data as NpcData} onChange={onChange} options={options as Options} />;
  }
  return <PlaybookEditor data={data as PlaybookData} onChange={onChange} />;
}

export const avatarWorkshop: WorkshopModule = {
  types: [
    {
      type: "playbook",
      plural: t("Livrets"),
      createLabel: t("Créer un livret"),
      newTitle: t("Nouveau livret"),
    },
    {
      type: "technique",
      plural: t("Techniques"),
      createLabel: t("Créer une technique"),
      newTitle: t("Nouvelle technique"),
    },
    {
      type: "npc",
      plural: t("PNJ"),
      createLabel: t("Créer un PNJ"),
      newTitle: t("Nouveau PNJ"),
    },
  ],
  typeNames: { playbook: t("Livret"), technique: t("Technique"), npc: t("PNJ") },
  imageTypes: ["npc"],
  officialLabel: t("Contenu officiel"),

  blank(type): PlaybookData | TechniqueData | NpcData {
    if (type === "technique")
      return { approach: "advance_attack", training: "universal", rare: false };
    if (type === "npc") {
      return {
        rank: "minor",
        fatigue: RANK_FATIGUE.minor,
        balance: 0,
        conditions: [],
        techniques: [],
      };
    }
    return {
      stats: { creativity: 0, focus: 0, harmony: 0, passion: 0 },
      principles: [frenchText(""), frenchText("")],
      feature: { name: frenchText("") },
      moves: [],
      demeanors: [],
      historyQuestions: [],
      connections: [],
    };
  },

  // Les PNJ reprennent des techniques du workshop.
  async loadOptions(): Promise<Options> {
    const entries = await loadContent<AvatarContentEntry>("avatar");
    return {
      techniques: entries.filter((entry): entry is TechniqueEntry => entry.type === "technique"),
    };
  },

  Editor,

  // Les listes saisies ligne par ligne perdent leurs lignes vides à l'enregistrement.
  normalize(type, data) {
    if (type === "npc") {
      // Une technique sans nom ni effet est une ligne laissée vide.
      const npc = data as NpcData;
      return {
        ...npc,
        conditions: cleanLines(npc.conditions),
        techniques: npc.techniques
          .map((technique) => ({ ...technique, name: technique.name.trim() }))
          .filter((technique) => technique.name || technique.description),
      };
    }
    if (type !== "playbook") return data;
    const playbook = data as PlaybookData;
    return {
      ...playbook,
      demeanors: cleanLines(playbook.demeanors),
      historyQuestions: cleanLines(playbook.historyQuestions),
      connections: cleanLines(playbook.connections),
    };
  },

  problems(type, data) {
    if (type === "npc") {
      return (data as NpcData).techniques.some(
        (technique) => !technique.name.trim() && technique.description,
      )
        ? [t("Chaque technique doit avoir un nom.")]
        : [];
    }
    if (type !== "playbook") return [];
    const playbook = data as PlaybookData;
    return [
      ...(playbook.principles.every((principle) => localize(principle).trim())
        ? []
        : [t("Nommez les deux principes de l'équilibre.")]),
      ...(localize(playbook.feature.name).trim() ? [] : [t("Nommez la particularité du livret.")]),
      ...(playbook.moves.some((move) => !localize(move.name).trim())
        ? [t("Chaque manœuvre doit avoir un nom.")]
        : []),
    ];
  },

  Details,
};
