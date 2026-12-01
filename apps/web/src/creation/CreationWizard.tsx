/**
 * Cadre commun des assistants de création : la liste des étapes, l'étape en
 * cours, la navigation et la création finale.
 *
 * Les étapes se suivent, mais on peut revenir à n'importe laquelle. Rien
 * n'est bloquant : ce qui manque est signalé sous l'étape, et le personnage
 * reste modifiable sur sa fiche après la création.
 */
import { useEffect, useState, type ReactNode } from "react";
import { Link } from "react-router";
import { useUndoShortcuts } from "../sheet/common.tsx";
import { Button, Card, cx } from "../ui.tsx";
import { t } from "../translate.ts";

export type WizardStep = {
  id: string;
  title: string;
  /** Ce que l'étape demande, en une phrase. */
  intro?: string;
  content: ReactNode;
  /** Ce qui manque ou s'écarte des règles, signalé sans bloquer. */
  notes?: readonly string[];
};

export function CreationWizard({
  systemName,
  steps,
  undo,
  redo,
  canUndo,
  canRedo,
  onFinish,
}: {
  systemName: string;
  steps: readonly WizardStep[];
  undo(): void;
  redo(): void;
  canUndo: boolean;
  canRedo: boolean;
  /** Envoie le personnage au serveur et ouvre sa fiche. */
  onFinish(): Promise<void>;
}) {
  const [index, setIndex] = useState(0);
  const [state, setState] = useState<"idle" | "busy" | "failed">("idle");
  useUndoShortcuts(undo, redo);
  const step = steps[Math.min(index, steps.length - 1)];
  const last = index >= steps.length - 1;

  // Le brouillon n'existe qu'en mémoire : on prévient avant de quitter la page.
  useEffect(() => {
    if (state === "busy") return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [state]);

  /** Change d'étape et remonte en haut de la page. */
  const go = (next: number) => {
    setIndex(next);
    window.scrollTo({ top: 0 });
  };

  const finish = async () => {
    setState("busy");
    try {
      await onFinish();
    } catch {
      setState("failed");
    }
  };

  if (!step) return null;
  return (
    <main className="mx-auto flex max-w-6xl flex-col gap-4 p-4">
      <header className="flex flex-wrap items-center gap-3">
        <Link
          to="/"
          className="text-sm text-neutral-500 hover:text-neutral-900"
          onClick={(event) => {
            if (!window.confirm(t("Quitter la création ? Le personnage ne sera pas créé."))) {
              event.preventDefault();
            }
          }}
        >
          {t("← Personnages")}
        </Link>
        <h1 className="flex-1 text-xl font-bold">
          {t("Nouveau personnage")}{" "}
          <span className="font-normal text-neutral-500">· {systemName}</span>
        </h1>
        <Button onClick={undo} disabled={!canUndo} title={t("Annuler (Ctrl+Z)")}>
          {t("Annuler")}
        </Button>
        <Button onClick={redo} disabled={!canRedo} title={t("Rétablir (Ctrl+Maj+Z)")}>
          {t("Rétablir")}
        </Button>
      </header>

      <div className="grid grid-cols-1 items-start gap-4 md:grid-cols-[14rem_1fr]">
        {/* La liste des étapes reste visible quand l'étape en cours est longue. */}
        <nav aria-label={t("Étapes de la création")} className="md:sticky md:top-4">
          <ol className="flex flex-wrap gap-1 md:flex-col">
            {steps.map((candidate, position) => (
              <li key={candidate.id}>
                <button
                  type="button"
                  aria-current={position === index ? "step" : undefined}
                  onClick={() => go(position)}
                  className={cx(
                    "flex w-full items-center gap-2 rounded-md px-2 py-1 text-left text-sm",
                    position === index
                      ? "bg-neutral-900 text-white"
                      : "text-neutral-600 hover:bg-neutral-200/70",
                  )}
                >
                  <span className="w-5 text-right tabular-nums">{position + 1}.</span>
                  <span className="flex-1">{candidate.title}</span>
                  {candidate.notes && candidate.notes.length > 0 && position !== index && (
                    <span
                      className="h-2 w-2 rounded-full bg-amber-500"
                      title={t("Des éléments restent à compléter")}
                    />
                  )}
                </button>
              </li>
            ))}
          </ol>
        </nav>

        <Card className="p-4">
          <h2 className="text-lg font-semibold">{step.title}</h2>
          {step.intro && <p className="mb-3 text-sm text-neutral-600">{step.intro}</p>}
          {/* La clé repart d'un état local neuf à chaque étape. */}
          <div key={step.id}>{step.content}</div>
          {step.notes && step.notes.length > 0 && (
            <ul className="mt-4 rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-900">
              {step.notes.map((note) => (
                <li key={note}>{note}</li>
              ))}
            </ul>
          )}
          <div className="mt-6 flex items-center justify-between gap-2">
            <Button onClick={() => go(index - 1)} disabled={index === 0}>
              {t("Précédent")}
            </Button>
            {last ? (
              <div className="flex items-center gap-3">
                {state === "failed" && (
                  <span className="text-sm text-red-700">
                    {t("La création a échoué. Réessayez.")}
                  </span>
                )}
                <Button variant="primary" onClick={finish} disabled={state === "busy"}>
                  {state === "busy" ? t("Création…") : t("Créer le personnage")}
                </Button>
              </div>
            ) : (
              <Button variant="primary" onClick={() => go(index + 1)}>
                {t("Suivant :")} {steps[index + 1]?.title}
              </Button>
            )}
          </div>
        </Card>
      </div>
    </main>
  );
}

/** Une carte sélectionnable, pour choisir une race, une classe, un livret… */
export function ChoiceCard({
  selected,
  onSelect,
  title,
  subtitle,
}: {
  selected: boolean;
  onSelect(): void;
  title: string;
  subtitle?: string;
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onSelect}
      className={cx(
        "rounded-lg border px-3 py-2 text-left text-sm transition-colors",
        selected
          ? "border-neutral-900 bg-neutral-900 text-white"
          : "border-neutral-300 bg-white hover:border-neutral-500",
      )}
    >
      <span className="block font-medium">{title}</span>
      {subtitle && (
        <span className={cx("block text-xs", selected ? "text-neutral-300" : "text-neutral-500")}>
          {subtitle}
        </span>
      )}
    </button>
  );
}

/** Contenu d'une étape : la liste des cartes à gauche, le détail de la sélection à droite. */
export function PickerLayout({ cards, details }: { cards: ReactNode; details: ReactNode }) {
  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
      <div className="grid grid-cols-2 content-start gap-2 sm:grid-cols-3 lg:grid-cols-2">
        {cards}
      </div>
      <div className="min-w-0">{details}</div>
    </div>
  );
}
