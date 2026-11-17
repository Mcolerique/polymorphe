/**
 * Onglet Techniques : les techniques de combat apprises, leur approche et leur
 * maîtrise (acquise, pratiquée, maîtrisée).
 */
import { MASTERY_LEVELS, type Mastery } from "@polymorphe/avatar";
import { localize } from "../i18n.ts";
import { Button, SectionTitle, Select } from "../ui.tsx";
import { useAvatarSheet } from "./context.ts";
import { APPROACH_NAMES, MASTERY_NAMES, TRAINING_NAMES } from "./labels.ts";
import { Picker } from "./Picker.tsx";

export function TechniquesTab() {
  const { sheet, find, dispatch } = useAvatarSheet();
  return (
    <>
      <SectionTitle>Techniques de combat</SectionTitle>
      {sheet.techniques.length === 0 ? (
        <p className="text-sm text-neutral-500">Aucune technique pour l'instant.</p>
      ) : (
        <ul className="text-sm">
          {sheet.techniques.map((technique) => {
            const entry = find(technique.ref.id);
            const training = entry?.type === "technique" ? entry.data.training : undefined;
            return (
              <li
                key={technique.index}
                className="border-t border-neutral-100 py-1 first:border-t-0"
              >
                <span className="flex flex-wrap items-center gap-2">
                  <span className="min-w-0 flex-1">
                    <span className="font-medium">{localize(technique.name)}</span>
                    <span className="block text-xs text-neutral-500">
                      {technique.approach && APPROACH_NAMES[technique.approach]}
                      {training && ` · ${TRAINING_NAMES[training]}`}
                    </span>
                  </span>
                  <Select
                    aria-label={`Maîtrise de ${localize(technique.name)}`}
                    value={technique.mastery}
                    onChange={(mastery) =>
                      dispatch({
                        type: "setMastery",
                        index: technique.index,
                        mastery: mastery as Mastery,
                      })
                    }
                    options={MASTERY_LEVELS.map((level) => ({
                      value: level,
                      label: MASTERY_NAMES[level],
                    }))}
                  />
                  <Button
                    variant="ghost"
                    aria-label={`Retirer ${localize(technique.name)}`}
                    onClick={() => dispatch({ type: "removeTechnique", index: technique.index })}
                  >
                    Retirer
                  </Button>
                </span>
                {technique.description && (
                  <span className="block whitespace-pre-line text-neutral-700">
                    {localize(technique.description)}
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      )}
      <SectionTitle>Apprendre une technique</SectionTitle>
      <Picker
        types={["technique"]}
        placeholder="Chercher une technique"
        detail={(entry) =>
          `${APPROACH_NAMES[entry.data.approach]} · ${TRAINING_NAMES[entry.data.training]}${entry.data.rare ? " · rare" : ""}`
        }
        onPick={(entry) =>
          dispatch({ type: "addTechnique", ref: { id: entry.id, revision: entry.revision } })
        }
      />
    </>
  );
}
