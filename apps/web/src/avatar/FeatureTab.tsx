/**
 * Onglet Particularité : la mécanique propre au livret (point de repère,
 * etc.). Son texte vient du livret ; la fiche offre des notes libres et des
 * cases ou compteurs à créer selon les besoins du livret.
 */
import { useState } from "react";
import { localize } from "../i18n.ts";
import { Button, CommitInput, CommitTextArea, cx, SectionTitle } from "../ui.tsx";
import { useAvatarSheet } from "./context.ts";
import { t } from "../translate.ts";

/** Un compteur de particularité : des cases à cocher, de gauche à droite. */
function Box({ id }: { id: string }) {
  const { character, dispatch } = useAvatarSheet();
  const box = character.feature.boxes.find((candidate) => candidate.id === id);
  if (!box) return null;
  return (
    <li className="flex flex-wrap items-center gap-2 py-1">
      <CommitInput
        aria-label={t("Libellé du compteur")}
        className="min-w-0 flex-1 py-0"
        value={box.label}
        onCommit={(label) => dispatch({ type: "updateFeatureBox", id, changes: { label } })}
      />
      <span className="flex gap-1">
        {Array.from({ length: box.max }, (_, index) => {
          const marked = index < box.value;
          return (
            <button
              key={index}
              type="button"
              aria-label={t("{0} {1} sur {2} : {3}", [
                box.label,
                index + 1,
                box.max,
                marked ? t("cochée") : t("libre"),
              ])}
              onClick={() =>
                dispatch({
                  type: "updateFeatureBox",
                  id,
                  changes: { value: marked ? index : index + 1 },
                })
              }
              className={cx(
                "h-5 w-5 rounded border-2",
                marked ? "border-neutral-900 bg-neutral-900" : "border-neutral-300 bg-white",
              )}
            />
          );
        })}
      </span>
      <Button
        variant="ghost"
        className="px-1 py-0 text-xs"
        aria-label={t("Une case de moins pour {0}", [box.label])}
        disabled={box.max <= 1}
        onClick={() => dispatch({ type: "updateFeatureBox", id, changes: { max: box.max - 1 } })}
      >
        −
      </Button>
      <Button
        variant="ghost"
        className="px-1 py-0 text-xs"
        aria-label={t("Une case de plus pour {0}", [box.label])}
        disabled={box.max >= 20}
        onClick={() => dispatch({ type: "updateFeatureBox", id, changes: { max: box.max + 1 } })}
      >
        +
      </Button>
      <Button
        variant="ghost"
        className="py-0 text-xs"
        aria-label={t("Retirer {0}", [box.label])}
        onClick={() => dispatch({ type: "removeFeatureBox", id })}
      >
        {t("Retirer")}
      </Button>
    </li>
  );
}

export function FeatureTab() {
  const { character, sheet, dispatch } = useAvatarSheet();
  const [label, setLabel] = useState("");
  const feature = sheet.playbook?.feature;
  return (
    <>
      <SectionTitle>{feature ? localize(feature.name) : t("Particularité du livret")}</SectionTitle>
      {feature?.description ? (
        <p className="text-sm whitespace-pre-line text-neutral-700">
          {localize(feature.description)}
        </p>
      ) : (
        <p className="text-sm text-neutral-500">
          {feature
            ? t("Le livret ne décrit pas sa particularité.")
            : t("Choisissez d'abord un livret.")}
        </p>
      )}

      <SectionTitle>{t("Notes")}</SectionTitle>
      <CommitTextArea
        aria-label={t("Notes de la particularité")}
        rows={5}
        placeholder={t("Votre point de repère, vos engagements, ce que demande votre livret…")}
        value={character.feature.notes}
        onCommit={(value) => dispatch({ type: "setFeatureNotes", value })}
      />

      <SectionTitle>{t("Cases et compteurs")}</SectionTitle>
      {character.feature.boxes.length > 0 && (
        <ul className="text-sm">
          {character.feature.boxes.map((box) => (
            <Box key={box.id} id={box.id} />
          ))}
        </ul>
      )}
      <form
        className="mt-1 flex gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          if (!label.trim()) return;
          dispatch({
            type: "addFeatureBox",
            box: { id: crypto.randomUUID(), label: label.trim(), max: 3, value: 0 },
          });
          setLabel("");
        }}
      >
        <input
          aria-label={t("Nom du nouveau compteur")}
          placeholder={t("Nom d'un compteur (3 cases, ajustables)")}
          value={label}
          onChange={(event) => setLabel(event.target.value)}
          className="min-w-0 flex-1 rounded-md border border-neutral-300 px-2 py-1 text-sm"
        />
        <Button type="submit" disabled={!label.trim()}>
          {t("Ajouter")}
        </Button>
      </form>
    </>
  );
}
