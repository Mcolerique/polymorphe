import { CommitInput, CommitTextArea, SectionTitle } from "../../ui.tsx";
import { useSheet } from "../context.ts";
import { Portrait } from "../Portrait.tsx";

/**
 * Champs de texte libre du personnage, dans l'ordre d'affichage. `rows` donne
 * la hauteur du champ ; absent, le texte tient sur une ligne.
 */
const IDENTITY_FIELDS = [
  { field: "alignment", label: "Alignement", placeholder: "Neutre bon, chaotique neutre…" },
  {
    field: "traits",
    label: "Traits de personnalité",
    placeholder: "Toujours un mot gentil, ne supporte pas le mensonge…",
    rows: 2,
  },
  { field: "ideals", label: "Idéaux", placeholder: "Ce en quoi le personnage croit", rows: 2 },
  {
    field: "bonds",
    label: "Liens",
    placeholder: "Les personnes, lieux ou causes qui comptent",
    rows: 2,
  },
  { field: "flaws", label: "Défauts", placeholder: "Une faiblesse, un vice, une peur", rows: 2 },
  {
    field: "description",
    label: "Description",
    placeholder: "Âge, taille, cheveux, tenue…",
    rows: 3,
  },
  { field: "backstory", label: "Histoire", placeholder: "D'où vient ce personnage ?", rows: 6 },
  { field: "notes", label: "Notes", placeholder: "Noms, lieux, dettes, pistes à suivre", rows: 6 },
] as const;

/** Onglet des textes libres : personnalité, description, histoire, notes de partie. */
export function NotesTab() {
  const { character, dispatch } = useSheet();

  return (
    <div>
      <SectionTitle>Portrait</SectionTitle>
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
