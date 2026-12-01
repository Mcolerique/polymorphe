/**
 * Choix des sorts appris à la montée de niveau.
 *
 * Le nombre de sorts vient des tables de la classe (sorts mineurs connus,
 * sorts connus ou inscrits au grimoire), moins ceux déjà rattachés à la
 * classe. Seuls les sorts de la liste de la classe, d'un niveau accessible,
 * sont proposés. Dépasser le nombre prévu est signalé, pas interdit.
 */
import { useState } from "react";
import type {
  Dnd5eCharacter,
  Dnd5eContentEntry,
  EntryOf,
  Spellcasting,
  SpellsToLearn,
} from "@polymorphe/dnd5e";
import { localize } from "../i18n.ts";
import { useSheet } from "./context.ts";
import { t } from "../translate.ts";

type Find = (id: string) => Dnd5eContentEntry | undefined;
type SpellEntry = EntryOf<"spell">;

/** Magie d'une classe : la sienne, sinon celle de sa sous-classe (chevalier occulte). */
export function classSpellcasting(
  find: Find,
  classId: string,
  subclassIds: readonly string[],
): Spellcasting | undefined {
  const cls = find(classId);
  if (cls?.type === "class" && cls.data.spellcasting) return cls.data.spellcasting;
  for (const id of subclassIds) {
    const subclass = find(id);
    if (subclass?.type === "subclass" && subclass.data.spellcasting) {
      return subclass.data.spellcasting;
    }
  }
  return undefined;
}

/** Sorts mineurs et sorts de niveau 1 ou plus déjà rattachés à une classe. */
export function knownSpellCounts(
  character: Dnd5eCharacter,
  find: Find,
  classId: string,
): { cantrips: number; spells: number } {
  let cantrips = 0;
  let spells = 0;
  for (const spell of character.spells) {
    if (spell.source.kind !== "class" || spell.source.classId !== classId) continue;
    const entry = find(spell.spellRef.id);
    if (entry?.type === "spell" && entry.data.level === 0) cantrips++;
    else spells++;
  }
  return { cantrips, spells };
}

/** Retire accents et majuscules, pour une recherche tolérante. */
function normalize(text: string): string {
  return text
    .normalize("NFD")
    .replaceAll(/\p{Diacritic}/gu, "")
    .toLowerCase();
}

/** Une liste de sorts à cocher, avec sa recherche et son compteur. */
function SpellList({
  title,
  expected,
  spells,
  chosen,
  onToggle,
}: {
  title: string;
  expected: number;
  spells: readonly SpellEntry[];
  chosen: readonly string[];
  onToggle(id: string, checked: boolean): void;
}) {
  const [query, setQuery] = useState("");
  const words = normalize(query).split(/\s+/).filter(Boolean);
  const count = spells.filter((spell) => chosen.includes(spell.id)).length;
  const shown = spells.filter((spell) => {
    const text = normalize(`${spell.name.fr ?? ""} ${spell.name.en}`);
    return words.every((word) => text.includes(word));
  });
  return (
    <div>
      <p className="mb-1 flex items-baseline justify-between gap-2">
        <span className="font-medium">{title}</span>
        <span className={count > expected ? "text-amber-800" : "text-neutral-500"}>
          {expected > 1
            ? t("{0} / {1} choisis", [count, expected])
            : t("{0} / {1} choisi", [count, expected])}
          {count > expected && t(" : plus que ce que la classe prévoit")}
        </span>
      </p>
      <input
        type="search"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder={t("Chercher un sort")}
        aria-label={t("Chercher : {0}", [title])}
        className="mb-1 w-full rounded-md border border-neutral-300 px-2 py-1 text-sm focus:border-neutral-500 focus:outline-none"
      />
      <ul className="max-h-64 overflow-y-auto rounded-md border border-neutral-200">
        {shown.map((spell) => (
          <li key={spell.id} className="border-b border-neutral-100 px-2 py-1 last:border-b-0">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={chosen.includes(spell.id)}
                onChange={(event) => onToggle(spell.id, event.target.checked)}
              />
              <span className="flex-1">{localize(spell.name)}</span>
              {spell.data.level > 0 && (
                <span className="text-xs text-neutral-500">
                  {t("niveau")} {spell.data.level}
                </span>
              )}
            </label>
          </li>
        ))}
        {shown.length === 0 && (
          <li className="px-2 py-1 text-neutral-500">{t("Aucun sort ne correspond.")}</li>
        )}
      </ul>
    </div>
  );
}

/**
 * Les sorts à apprendre pour une classe : sorts mineurs, puis sorts de niveau
 * 1 ou plus. `chosen` liste les identifiants des sorts cochés.
 */
export function SpellChoice({
  classId,
  toLearn,
  preparesSpells,
  chosen,
  onChange,
}: {
  classId: string;
  toLearn: SpellsToLearn;
  preparesSpells: boolean;
  chosen: readonly string[];
  onChange(chosen: string[]): void;
}) {
  const { character, entries } = useSheet();
  const known = new Set(character.spells.map((spell) => spell.spellRef.id));
  // Sorts de la liste de la classe que le personnage ne connaît pas encore,
  // plus ceux déjà cochés (l'assistant de création les ajoute au fur et à mesure).
  const candidates = entries
    .filter(
      (entry): entry is SpellEntry =>
        entry.type === "spell" &&
        entry.data.classes.includes(classId) &&
        (!known.has(entry.id) || chosen.includes(entry.id)),
    )
    .sort(
      (a, b) =>
        a.data.level - b.data.level || localize(a.name).localeCompare(localize(b.name), "fr"),
    );
  const toggle = (id: string, checked: boolean) =>
    onChange(checked ? [...chosen, id] : chosen.filter((other) => other !== id));

  if (toLearn.cantrips === 0 && toLearn.spells === 0) {
    return (
      <p className="text-neutral-500">
        {preparesSpells
          ? t(
              "Aucun sort à apprendre à ce niveau. Les sorts préparés se choisissent dans l'onglet Sorts.",
            )
          : t("Aucun sort à apprendre à ce niveau.")}
      </p>
    );
  }
  return (
    <div className="flex flex-col gap-4">
      {toLearn.cantrips > 0 && (
        <SpellList
          title={t("Sorts mineurs")}
          expected={toLearn.cantrips}
          spells={candidates.filter((spell) => spell.data.level === 0)}
          chosen={chosen}
          onToggle={toggle}
        />
      )}
      {toLearn.spells > 0 && (
        <SpellList
          title={preparesSpells ? t("Sorts inscrits au grimoire") : t("Sorts connus")}
          expected={toLearn.spells}
          spells={candidates.filter(
            (spell) => spell.data.level > 0 && spell.data.level <= toLearn.maxLevel,
          )}
          chosen={chosen}
          onToggle={toggle}
        />
      )}
      {preparesSpells && toLearn.spells > 0 && (
        <p className="text-xs text-neutral-500">
          {t(
            "Les sorts appris s'ajoutent sans être préparés : cochez ceux du jour dans l'onglet Sorts.",
          )}
        </p>
      )}
    </div>
  );
}
