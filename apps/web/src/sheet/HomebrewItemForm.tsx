/**
 * Formulaire de création et de modification d'un objet maison : un objet
 * absent du contenu, créé pour ce seul personnage.
 *
 * Les poids se saisissent en kilogrammes, comme dans les livres français ; ils
 * sont stockés en livres, l'unité du contenu (une livre vaut un demi-kilo).
 */
import { useState } from "react";
import { isValidFormula } from "@polymorphe/core";
import { ABILITIES, type EntryOf, type Effect } from "@polymorphe/dnd5e";
import { ABILITY_NAMES, localize } from "../i18n.ts";
import { Button, Card, Select } from "../ui.tsx";
import { t } from "../translate.ts";

type ItemEntry = EntryOf<"item">;

/** Conversion entre l'unité du contenu (livre) et celle affichée (kilogramme). */
export const POUNDS_TO_KG = 0.5;

/** Cibles proposées pour le bonus d'un objet maison. */
const BONUS_TARGETS = [
  { value: "ac", label: t("Classe d'armure") },
  { value: "attack", label: t("Attaque des armes") },
  { value: "damage", label: t("Dégâts des armes") },
  { value: "spell-dc", label: t("DD des sorts") },
  { value: "spell-attack", label: t("Attaque des sorts") },
  { value: "initiative", label: t("Initiative") },
  { value: "speed", label: t("Vitesse (en pieds)") },
  ...ABILITIES.map((ability) => ({
    value: `save:${ability}`,
    label: t("Sauvegarde de {0}", [ABILITY_NAMES[ability]]),
  })),
  { value: "saves", label: t("Toutes les sauvegardes") },
  ...ABILITIES.map((ability) => ({
    value: `ability:${ability}`,
    label: t("Score de {0}", [ABILITY_NAMES[ability]]),
  })),
];

/** Valeurs du formulaire, en texte tant qu'elles ne sont pas validées. */
type Draft = {
  name: string;
  weightKg: string;
  description: string;
  requiresAttunement: boolean;
  bonusTarget: string;
  bonusValue: string;
  container: boolean;
  capacityKg: string;
  weightlessContents: boolean;
  external: boolean;
};

/** Remplit le formulaire à partir d'un objet existant. */
function toDraft(entry?: ItemEntry): Draft {
  const data = entry?.data;
  // Le formulaire ne sait représenter qu'un bonus : le premier. « Toutes les
  // sauvegardes » est rangé comme six bonus identiques.
  const bonuses = (data?.effects ?? []).filter(
    (effect): effect is Extract<Effect, { type: "bonus" }> => effect.type === "bonus",
  );
  const allSaves =
    bonuses.length === ABILITIES.length &&
    bonuses.every((effect, index) => effect.target === `save:${ABILITIES[index]}`);
  const [first] = bonuses;
  return {
    name: localize(entry?.name),
    weightKg: data ? String(data.weight * POUNDS_TO_KG) : "0",
    description: localize(data?.description),
    requiresAttunement: data?.requiresAttunement ?? false,
    bonusTarget: allSaves ? "saves" : (first?.target ?? ""),
    bonusValue: first?.value ?? "1",
    container: Boolean(data?.container),
    capacityKg:
      data?.container?.capacity !== undefined ? String(data.container.capacity * POUNDS_TO_KG) : "",
    weightlessContents: data?.container?.weightlessContents ?? false,
    external: data?.container?.external ?? false,
  };
}

/** Lit un nombre décimal positif saisi à la française (virgule acceptée). */
function parseKg(text: string): number | undefined {
  const value = Number(text.replace(",", ".").trim() || "0");
  return Number.isFinite(value) && value >= 0 ? value : undefined;
}

export function HomebrewItemForm({
  entry,
  onSubmit,
  onCancel,
}: {
  /** Objet à modifier. Absent : création. */
  entry?: ItemEntry;
  onSubmit(entry: ItemEntry): void;
  onCancel(): void;
}) {
  const [draft, setDraft] = useState(() => toDraft(entry));
  const [error, setError] = useState("");
  const set = <Key extends keyof Draft>(key: Key, value: Draft[Key]) => {
    setDraft((previous) => ({ ...previous, [key]: value }));
    setError("");
  };

  const submit = () => {
    const name = draft.name.trim();
    if (!name) return setError(t("Donnez un nom à l'objet."));
    const weight = parseKg(draft.weightKg);
    if (weight === undefined) return setError(t("Le poids doit être un nombre positif, en kg."));
    const capacity = draft.capacityKg.trim() ? parseKg(draft.capacityKg) : undefined;
    if (draft.capacityKg.trim() && capacity === undefined) {
      return setError(t("La capacité doit être un nombre positif, en kg."));
    }
    if (draft.bonusTarget && !isValidFormula(draft.bonusValue)) {
      return setError(t("Le bonus doit être un nombre ou une formule, par exemple 1 ou mod.cha."));
    }

    const targets =
      draft.bonusTarget === "saves"
        ? ABILITIES.map((ability) => `save:${ability}`)
        : draft.bonusTarget
          ? [draft.bonusTarget]
          : [];
    const description = draft.description.trim();

    onSubmit({
      type: "item",
      // Un nouvel objet reçoit un identifiant unique ; une modification garde le sien.
      id: entry?.id ?? `item:homebrew-${crypto.randomUUID()}`,
      revision: entry?.revision ?? 1,
      name: { en: name, fr: name },
      data: {
        kind: "gear",
        category: "homebrew",
        weight: weight / POUNDS_TO_KG,
        requiresAttunement: draft.requiresAttunement,
        ...(description ? { description: { en: description, fr: description } } : {}),
        effects: targets.map((target) => ({
          type: "bonus" as const,
          target,
          value: draft.bonusValue.trim(),
          // Sur un objet à harmoniser, le bonus ne compte qu'une fois harmonisé.
          ...(draft.requiresAttunement ? { when: "attuned" as const } : {}),
        })),
        ...(draft.container
          ? {
              container: {
                ...(capacity !== undefined ? { capacity: capacity / POUNDS_TO_KG } : {}),
                weightlessContents: draft.weightlessContents,
                external: draft.external,
              },
            }
          : {}),
      },
    });
  };

  const field = "rounded-field border border-line-strong px-2 py-1 text-sm";
  return (
    <Card className="mt-2 border-line-strong text-sm">
      <p className="mb-2 font-semibold">{entry ? t("Modifier l'objet") : t("Créer un objet")}</p>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_auto]">
        <input
          className={field}
          aria-label={t("Nom de l'objet")}
          placeholder={t("Nom : Médaillon de la sœur")}
          value={draft.name}
          onChange={(event) => set("name", event.target.value)}
        />
        <label className="flex items-center gap-1">
          {t("Poids")}
          <input
            className={`${field} w-20 text-right`}
            aria-label={t("Poids en kilogrammes")}
            inputMode="decimal"
            value={draft.weightKg}
            onChange={(event) => set("weightKg", event.target.value)}
          />
          {t("kg")}
        </label>
      </div>
      <textarea
        className={`${field} mt-2 w-full`}
        rows={3}
        aria-label={t("Description de l'objet")}
        placeholder={t("Ce que fait l'objet, d'où il vient")}
        value={draft.description}
        onChange={(event) => set("description", event.target.value)}
      />

      <div className="mt-2 flex flex-wrap items-center gap-2">
        <span>{t("Bonus quand équipé")}</span>
        <Select
          aria-label={t("Cible du bonus")}
          placeholder={t("Aucun")}
          value={draft.bonusTarget}
          onChange={(value) => set("bonusTarget", value)}
          options={BONUS_TARGETS}
        />
        {draft.bonusTarget && (
          <input
            className={`${field} w-24`}
            aria-label={t("Valeur du bonus")}
            value={draft.bonusValue}
            onChange={(event) => set("bonusValue", event.target.value)}
          />
        )}
        <label className="flex items-center gap-1">
          <input
            type="checkbox"
            checked={draft.requiresAttunement}
            onChange={(event) => set("requiresAttunement", event.target.checked)}
          />
          {t("Demande une harmonisation")}
        </label>
      </div>

      <div className="mt-2 flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-1">
          <input
            type="checkbox"
            checked={draft.container}
            onChange={(event) => set("container", event.target.checked)}
          />
          {t("Peut contenir d'autres objets")}
        </label>
        {draft.container && (
          <>
            <label className="flex items-center gap-1">
              {t("Capacité")}
              <input
                className={`${field} w-20 text-right`}
                aria-label={t("Capacité en kilogrammes")}
                inputMode="decimal"
                placeholder="—"
                value={draft.capacityKg}
                onChange={(event) => set("capacityKg", event.target.value)}
              />
              {t("kg")}
            </label>
            <label className="flex items-center gap-1">
              <input
                type="checkbox"
                checked={draft.weightlessContents}
                onChange={(event) => set("weightlessContents", event.target.checked)}
              />
              {t("Le contenu ne pèse rien")}
            </label>
            <label className="flex items-center gap-1">
              <input
                type="checkbox"
                checked={draft.external}
                onChange={(event) => set("external", event.target.checked)}
              />
              {t("Pas porté par le personnage (monture, chariot…)")}
            </label>
          </>
        )}
      </div>

      {error && <p className="mt-2 text-xs text-danger">{error}</p>}
      <div className="mt-3 flex gap-2">
        <Button variant="primary" onClick={submit}>
          {entry ? t("Enregistrer") : t("Créer et ajouter")}
        </Button>
        <Button variant="ghost" onClick={onCancel}>
          {t("Fermer sans enregistrer")}
        </Button>
      </div>
    </Card>
  );
}
