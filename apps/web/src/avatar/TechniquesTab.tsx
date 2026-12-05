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
import { useLocked } from "../layout/consultation.tsx";
import { t } from "../translate.ts";

export function TechniquesTab() {
  const { sheet, find, dispatch } = useAvatarSheet();
  const locked = useLocked();
  return (
    <>
      <SectionTitle>{t("Techniques de combat")}</SectionTitle>
      {sheet.techniques.length === 0 ? (
        <p className="text-sm text-muted">{t("Aucune technique pour l'instant.")}</p>
      ) : (
        <ul className="text-sm">
          {sheet.techniques.map((technique) => {
            const entry = find(technique.ref.id);
            const training = entry?.type === "technique" ? entry.data.training : undefined;
            return (
              <li key={technique.index} className="border-t border-line py-1 first:border-t-0">
                <span className="flex flex-wrap items-center gap-2">
                  <span className="min-w-0 flex-1">
                    <span className="font-medium">{localize(technique.name)}</span>
                    <span className="block text-xs text-muted">
                      {technique.approach && APPROACH_NAMES[technique.approach]}
                      {training && ` · ${TRAINING_NAMES[training]}`}
                    </span>
                  </span>
                  <Select
                    aria-label={t("Maîtrise de {0}", [localize(technique.name)])}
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
                    aria-label={t("Retirer {0}", [localize(technique.name)])}
                    onClick={() => dispatch({ type: "removeTechnique", index: technique.index })}
                  >
                    {t("Retirer")}
                  </Button>
                </span>
                {technique.description && (
                  <span className="block whitespace-pre-line text-ink-soft">
                    {localize(technique.description)}
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {!locked && <SectionTitle>{t("Apprendre une technique")}</SectionTitle>}
      <Picker
        types={["technique"]}
        placeholder={t("Chercher une technique")}
        detail={(entry) =>
          `${APPROACH_NAMES[entry.data.approach]} · ${TRAINING_NAMES[entry.data.training]}${entry.data.rare ? t(" · rare") : ""}`
        }
        onPick={(entry) =>
          dispatch({ type: "addTechnique", ref: { id: entry.id, revision: entry.revision } })
        }
      />
    </>
  );
}
