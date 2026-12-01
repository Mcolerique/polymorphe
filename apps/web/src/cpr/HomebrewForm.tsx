/**
 * Création et modification d'une entrée maison sur la fiche : une arme, une
 * armure, de l'équipement ou un cyberimplant absents du contenu, créés pour
 * ce seul personnage. Le formulaire reprend les éditeurs du workshop.
 */
import { useState } from "react";
import { contentEntrySchema, type CprContentEntry } from "@polymorphe/cpr";
import { localize } from "../i18n.ts";
import { Button, Card, Select } from "../ui.tsx";
import { cprWorkshop } from "../workshop/cpr.tsx";
import { t } from "../translate.ts";

type HomebrewType = CprContentEntry["type"];

export function HomebrewForm({
  types,
  entry,
  onSubmit,
  onCancel,
}: {
  /** Types proposés à la création ; une entrée existante garde le sien. */
  types: readonly HomebrewType[];
  entry?: CprContentEntry;
  onSubmit(entry: CprContentEntry): void;
  onCancel(): void;
}) {
  const [type, setType] = useState<HomebrewType>(entry?.type ?? types[0]!);
  const [name, setName] = useState(entry ? localize(entry.name) : "");
  const [data, setData] = useState<unknown>(entry?.data ?? cprWorkshop.blank(type));
  const [errors, setErrors] = useState<string[]>([]);
  const { Editor } = cprWorkshop;

  const submit = () => {
    const problems = [
      ...(name.trim() ? [] : [t("Donnez un nom.")]),
      ...cprWorkshop.problems(type, data),
    ];
    // Identifiant maison : `<type>:homebrew-…`, propre à ce personnage.
    const id = entry?.id ?? `${type}:homebrew-${crypto.randomUUID().slice(0, 8)}`;
    const parsed = contentEntrySchema.safeParse({
      type,
      id,
      revision: entry?.revision ?? 1,
      name: { en: name.trim(), fr: name.trim() },
      data,
    });
    if (!parsed.success && problems.length === 0) {
      problems.push(
        ...parsed.error.issues.map((issue) =>
          t("{0} : {1}", [issue.path.join(" › "), issue.message]),
        ),
      );
    }
    setErrors(problems);
    if (problems.length === 0 && parsed.success) onSubmit(parsed.data);
  };

  return (
    <Card className="mt-2 flex flex-col gap-3">
      <p className="text-sm font-medium">
        {entry ? t("Modifier : {0}", [localize(entry.name)]) : t("Créer pour ce personnage")}
      </p>
      <label className="flex flex-col gap-1 text-sm">
        <span className="text-neutral-600">{t("Nom")}</span>
        <input
          aria-label={t("Nom de l'objet maison")}
          className="rounded-md border border-neutral-300 px-2 py-1 text-sm"
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
      </label>
      {!entry && types.length > 1 && (
        <label className="flex items-center gap-2 text-sm">
          <span className="text-neutral-600">{t("Type")}</span>
          <Select
            aria-label={t("Type d'objet maison")}
            value={type}
            onChange={(value) => {
              // Changer de type repart d'une entrée vierge de ce type.
              setType(value as HomebrewType);
              setData(cprWorkshop.blank(value));
            }}
            options={types.map((value) => ({
              value,
              label: cprWorkshop.typeNames[value] ?? value,
            }))}
          />
        </label>
      )}
      <Editor type={type} data={data} onChange={setData} options={null} />
      {errors.length > 0 && (
        <ul role="alert" className="text-sm text-red-700">
          {errors.map((message) => (
            <li key={message}>{message}</li>
          ))}
        </ul>
      )}
      <p className="text-xs text-neutral-500">
        {t(
          "L'entrée reste propre à cette fiche. Vous pourrez la publier dans le workshop ensuite.",
        )}
      </p>
      <div className="flex gap-2">
        <Button variant="primary" onClick={submit}>
          {entry ? t("Enregistrer") : t("Créer")}
        </Button>
        <Button variant="ghost" onClick={onCancel}>
          {t("Annuler")}
        </Button>
      </div>
    </Card>
  );
}
