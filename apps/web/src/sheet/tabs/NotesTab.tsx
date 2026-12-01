import { CommitInput, CommitTextArea, SectionTitle } from "../../ui.tsx";
import { useSheet } from "../context.ts";
import { Portrait } from "../Portrait.tsx";
import { t } from "../../translate.ts";

/**
 * Champs de texte libre du personnage, dans l'ordre d'affichage. `rows` donne
 * la hauteur du champ ; absent, le texte tient sur une ligne.
 */
const IDENTITY_FIELDS = [
  { field: "alignment", label: t("Alignement"), placeholder: t("Neutre bon, chaotique neutre…") },
  {
    field: "traits",
    label: t("Traits de personnalité"),
    placeholder: t("Toujours un mot gentil, ne supporte pas le mensonge…"),
    rows: 2,
  },
  {
    field: "ideals",
    label: t("Idéaux"),
    placeholder: t("Ce en quoi le personnage croit"),
    rows: 2,
  },
  {
    field: "bonds",
    label: t("Liens"),
    placeholder: t("Les personnes, lieux ou causes qui comptent"),
    rows: 2,
  },
  {
    field: "flaws",
    label: t("Défauts"),
    placeholder: t("Une faiblesse, un vice, une peur"),
    rows: 2,
  },
  {
    field: "description",
    label: t("Description"),
    placeholder: t("Âge, taille, cheveux, tenue…"),
    rows: 3,
  },
  {
    field: "backstory",
    label: t("Histoire"),
    placeholder: t("D'où vient ce personnage ?"),
    rows: 6,
  },
  {
    field: "notes",
    label: t("Notes"),
    placeholder: t("Noms, lieux, dettes, pistes à suivre"),
    rows: 6,
  },
] as const;

/** Onglet des textes libres : personnalité, description, histoire, notes de partie. */
export function NotesTab() {
  const { character, dispatch } = useSheet();

  return (
    <div>
      <SectionTitle>{t("Portrait")}</SectionTitle>
      <Portrait
        size="lg"
        value={character.identity.portrait}
        name={character.identity.name}
        onChange={(value) => dispatch({ type: "setIdentity", field: "portrait", value })}
      />
      {IDENTITY_FIELDS.map((entry) => (
        <div key={entry.field}>
          <SectionTitle>{entry.label}</SectionTitle>
          {"rows" in entry ? (
            <CommitTextArea
              aria-label={entry.label}
              placeholder={entry.placeholder}
              rows={entry.rows}
              value={character.identity[entry.field]}
              onCommit={(value) => dispatch({ type: "setIdentity", field: entry.field, value })}
            />
          ) : (
            <CommitInput
              aria-label={entry.label}
              placeholder={entry.placeholder}
              className="w-full max-w-sm"
              value={character.identity[entry.field]}
              onCommit={(value) => dispatch({ type: "setIdentity", field: entry.field, value })}
            />
          )}
        </div>
      ))}
    </div>
  );
}
