/**
 * Le workshop d'Avatar Legends : livrets (avec leurs manœuvres) et techniques
 * de combat. Aucun contenu des livres n'est livré : tout se saisit ici, ou
 * s'importe depuis un pack local.
 */
import type { LocalizedText } from "@polymorphe/core";
import { APPROACH_IDS, STATS, TRAININGS, type EntryOf, type Stat } from "@polymorphe/avatar";
import { APPROACH_NAMES, STAT_NAMES, TRAINING_NAMES } from "../avatar/labels.ts";
import type { WorkshopEntry } from "../api.ts";
import { localize } from "../i18n.ts";
import type { WorkshopModule } from "../systems/types.ts";
import { Button, Select } from "../ui.tsx";
import { field, frenchText, NumberField, Row, TextArea } from "./editors.tsx";
import { t } from "../translate.ts";

type PlaybookData = EntryOf<"playbook">["data"];
type TechniqueData = EntryOf<"technique">["data"];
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
    <div className="flex flex-col gap-2 rounded-lg border border-neutral-200 p-2">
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
        <span className="text-neutral-600">{t("Bonus de caractéristique")}</span>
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
        <span className="text-neutral-600">{t("Caractéristiques de départ")}</span>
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
        <span className="text-neutral-500">{t("contre")}</span>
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
        <span className="text-neutral-600">{t("Manœuvres du livret")}</span>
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
        <span className="text-neutral-600">{t("Attitudes proposées (une par ligne)")}</span>
        <LinesField
          label={t("Attitudes proposées")}
          value={data.demeanors}
          onChange={(demeanors) => set({ demeanors })}
        />
      </div>
      <div className="flex flex-col gap-1 text-sm">
        <span className="text-neutral-600">{t("Questions d'histoire (une par ligne)")}</span>
        <LinesField
          label={t("Questions d'histoire")}
          value={data.historyQuestions}
          onChange={(historyQuestions) => set({ historyQuestions })}
        />
      </div>
      <div className="flex flex-col gap-1 text-sm">
        <span className="text-neutral-600">{t("Relations (une par ligne)")}</span>
        <LinesField
          label={t("Relations")}
          value={data.connections}
          onChange={(connections) => set({ connections })}
        />
      </div>
      <div className="flex flex-col gap-1 text-sm">
        <span className="text-neutral-600">{t("Moment d'équilibre")}</span>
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
        <span className="text-neutral-600">{t("Description")}</span>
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
        <span className="text-neutral-600">{t("Description")}</span>
        <TextArea
          label={t("Description de la technique")}
          value={data.description}
          onChange={(description) => set({ description })}
        />
      </div>
    </div>
  );
}

// ── Affichage ──

function Details({ entry }: { entry: WorkshopEntry }) {
  if (entry.type === "technique") {
    const data = entry.data as TechniqueData;
    return (
      <>
        <p className="text-sm text-neutral-600">
          {APPROACH_NAMES[data.approach]} · {TRAINING_NAMES[data.training]}
          {data.rare && t(" · rare")}
        </p>
        {data.description && (
          <p className="mt-2 text-sm whitespace-pre-line text-neutral-700">
            {localize(data.description)}
          </p>
        )}
      </>
    );
  }
  const data = entry.data as PlaybookData;
  return (
    <>
      <p className="text-sm text-neutral-600">
        {STATS.map(
          (stat) => `${STAT_NAMES[stat]} ${data.stats[stat] > 0 ? "+" : ""}${data.stats[stat]}`,
        ).join(" · ")}
      </p>
      <p className="text-sm">
        {t("Principes :")} {localize(data.principles[0])} {t("contre")}{" "}
        {localize(data.principles[1])}
      </p>
      {data.description && (
        <p className="mt-2 text-sm whitespace-pre-line text-neutral-700">
          {localize(data.description)}
        </p>
      )}
      <p className="mt-3 text-sm font-medium">{localize(data.feature.name)}</p>
      {data.feature.description && (
        <p className="text-sm whitespace-pre-line text-neutral-700">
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
                  <span className="block whitespace-pre-line text-neutral-700">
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
}: {
  type: string;
  data: unknown;
  onChange(data: unknown): void;
}) {
  if (type === "technique") {
    return <TechniqueEditor data={data as TechniqueData} onChange={onChange} />;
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
  ],
  typeNames: { playbook: t("Livret"), technique: t("Technique") },
  officialLabel: t("Contenu officiel"),

  blank(type): PlaybookData | TechniqueData {
    if (type === "technique")
      return { approach: "advance_attack", training: "universal", rare: false };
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

  async loadOptions() {
    return null;
  },

  Editor,

  // Les listes saisies ligne par ligne perdent leurs lignes vides à l'enregistrement.
  normalize(type, data) {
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
