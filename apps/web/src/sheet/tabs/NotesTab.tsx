import { CommitTextArea, SectionTitle } from "../../ui.tsx";
import { useSheet } from "../context.ts";

/** Onglet des textes libres : description, histoire, notes de partie. */
export function NotesTab() {
  const { character, dispatch } = useSheet();
  const fields = [
    { field: "description", label: "Description", placeholder: "Grand, cheveux roux, cape élimée" },
    { field: "backstory", label: "Histoire", placeholder: "D'où vient ce personnage ?" },
    { field: "notes", label: "Notes", placeholder: "Noms, lieux, dettes, pistes à suivre" },
  ] as const;

  return (
    <div>
      {fields.map(({ field, label, placeholder }) => (
        <div key={field}>
          <SectionTitle>{label}</SectionTitle>
          <CommitTextArea
            aria-label={label}
            placeholder={placeholder}
            value={character.identity[field]}
            onCommit={(value) => dispatch({ type: "setIdentity", field, value })}
          />
        </div>
      ))}
    </div>
  );
}
