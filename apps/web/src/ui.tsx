/**
 * Petits composants d'interface partagés par les pages.
 */
import { useEffect, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from "react";
import { useLocked } from "./layout/consultation.tsx";
import { t } from "./translate.ts";

/** Assemble des classes CSS en ignorant les valeurs vides. */
export function cx(...classes: (string | false | null | undefined)[]): string {
  return classes.filter(Boolean).join(" ");
}

export function Button({
  variant = "secondary",
  className,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "secondary" | "ghost" }) {
  // En consultation, les boutons d'action disparaissent : rien à modifier ici.
  if (useLocked()) return null;
  return (
    <button
      type="button"
      {...props}
      className={cx(
        "inline-flex items-center justify-center gap-1 rounded-control px-2.5 py-1 text-sm transition-colors",
        "disabled:cursor-not-allowed disabled:opacity-40",
        variant === "primary" && "bg-accent text-on-accent hover:bg-accent-hover",
        variant === "secondary" && "border border-line-strong bg-surface hover:bg-surface-2",
        variant === "ghost" && "hover:bg-surface-2",
        className,
      )}
    />
  );
}

export function Card({ className, children }: { className?: string; children: ReactNode }) {
  return (
    // `pm-card` applique la forme du thème (coins coupés en Cyberpunk RED…).
    <section className={cx("pm-card rounded-card border border-line bg-surface p-3", className)}>
      {children}
    </section>
  );
}

export function SectionTitle({ children, aside }: { children: ReactNode; aside?: ReactNode }) {
  return (
    <h3 className="pm-display mt-4 mb-1 flex items-baseline justify-between text-xs font-semibold tracking-wide text-accent uppercase first:mt-0">
      <span>{children}</span>
      {aside && <span className="font-normal tracking-normal normal-case">{aside}</span>}
    </h3>
  );
}

const fieldClass =
  "rounded-field border border-line-strong bg-surface px-2 py-1 text-sm focus:border-focus focus:outline-none";

/** Un champ en lecture : sans cadre ni fond, il se lit comme du texte. */
const lockedFieldClass =
  "rounded-field border border-transparent bg-transparent px-2 py-1 text-sm focus:outline-none [appearance:textfield]";

/**
 * Champ de texte qui ne valide sa valeur qu'à la sortie du champ ou sur Entrée.
 * Sans cela, chaque frappe créerait une entrée dans l'historique d'annulation.
 */
export function CommitInput({
  value,
  onCommit,
  className,
  ...props
}: {
  value: string;
  onCommit(value: string): void;
  className?: string;
  placeholder?: string;
  "aria-label"?: string;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const locked = useLocked();
  const commit = () => {
    if (draft !== null && draft !== value) onCommit(draft);
    setDraft(null);
  };
  return (
    <input
      {...props}
      readOnly={locked}
      className={cx(locked ? lockedFieldClass : fieldClass, className)}
      value={draft ?? value}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={commit}
      onKeyDown={(event) => {
        if (event.key === "Enter") event.currentTarget.blur();
        if (event.key === "Escape") setDraft(null);
      }}
    />
  );
}

/** Délai après la dernière frappe avant qu'un champ `live` applique sa valeur. */
const LIVE_DELAY = 400;

/**
 * Champ numérique entier, validé à la sortie du champ ou sur Entrée.
 *
 * Avec `live`, la valeur s'applique aussi pendant la saisie, un court instant
 * après la dernière frappe ou le dernier clic sur les flèches : les compteurs
 * qui en dépendent (points de création) suivent sans qu'il faille valider.
 * Le délai regroupe une saisie comme « 14 » en une seule modification.
 */
export function CommitNumber({
  value,
  onCommit,
  className,
  live = false,
  ...props
}: {
  value: number;
  onCommit(value: number): void;
  className?: string;
  live?: boolean;
  min?: number;
  max?: number;
  "aria-label"?: string;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const locked = useLocked();
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  // Le dernier `onCommit` reçu : le délai ne doit pas appeler une version périmée.
  const commitRef = useRef(onCommit);
  useEffect(() => {
    commitRef.current = onCommit;
  });
  useEffect(() => () => clearTimeout(timer.current), []);

  /** Applique un texte s'il désigne un entier différent de la valeur actuelle. */
  const apply = (text: string | null) => {
    const parsed = text === null ? Number.NaN : Number.parseInt(text, 10);
    if (Number.isFinite(parsed) && parsed !== value) commitRef.current(parsed);
  };
  const commit = () => {
    clearTimeout(timer.current);
    apply(draft);
    setDraft(null);
  };
  return (
    <input
      {...props}
      type="number"
      readOnly={locked}
      className={cx(
        locked ? lockedFieldClass : fieldClass,
        "w-16 text-right tabular-nums",
        className,
      )}
      value={draft ?? String(value)}
      onChange={(event) => {
        const text = event.target.value;
        setDraft(text);
        if (live) {
          clearTimeout(timer.current);
          timer.current = setTimeout(() => apply(text), LIVE_DELAY);
        }
      }}
      onBlur={commit}
      onKeyDown={(event) => {
        if (event.key === "Enter") event.currentTarget.blur();
        if (event.key === "Escape") {
          clearTimeout(timer.current);
          setDraft(null);
        }
      }}
    />
  );
}

/** Zone de texte longue, validée à la sortie du champ. */
export function CommitTextArea({
  value,
  onCommit,
  rows = 6,
  ...props
}: {
  value: string;
  onCommit(value: string): void;
  rows?: number;
  placeholder?: string;
  "aria-label"?: string;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  // En lecture, un paragraphe : le texte entier se lit sans faire défiler un champ.
  if (useLocked()) {
    return (
      <p className="px-2 py-1 text-sm whitespace-pre-wrap">
        {value || <span className="text-faint">{t("Rien de noté.")}</span>}
      </p>
    );
  }
  return (
    <textarea
      {...props}
      rows={rows}
      className={cx(fieldClass, "w-full resize-y")}
      value={draft ?? value}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={() => {
        if (draft !== null && draft !== value) onCommit(draft);
        setDraft(null);
      }}
    />
  );
}

export function Select({
  value,
  onChange,
  options,
  placeholder,
  className,
  ...props
}: {
  value: string;
  onChange(value: string): void;
  options: readonly { value: string; label: string }[];
  /** Libellé de l'option vide. Absent : pas d'option vide. */
  placeholder?: string;
  className?: string;
  "aria-label"?: string;
}) {
  // En lecture, le libellé de l'option choisie, comme du texte.
  if (useLocked()) {
    const chosen = options.find((option) => option.value === value);
    return (
      <span aria-label={props["aria-label"]} className={cx(lockedFieldClass, className)}>
        {chosen?.label ?? "—"}
      </span>
    );
  }
  return (
    <select
      {...props}
      className={cx(fieldClass, className)}
      value={value}
      onChange={(event) => onChange(event.target.value)}
    >
      {placeholder !== undefined && <option value="">{placeholder}</option>}
      {options.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </select>
  );
}

/**
 * Cases d'utilisations : une case par utilisation, grisée quand elle est
 * dépensée. Cliquer une case libre la dépense, cliquer une case dépensée la rend.
 */
export function Pips({
  max,
  used,
  label,
  onSpend,
  onRestore,
}: {
  max: number;
  used: number;
  label: string;
  onSpend(): void;
  onRestore(): void;
}) {
  return (
    <span className="inline-flex gap-1">
      {Array.from({ length: max }, (_, index) => {
        const spent = index < used;
        return (
          <button
            key={index}
            type="button"
            aria-label={t("{0} {1} sur {2} : {3}", [
              label,
              index + 1,
              max,
              spent ? t("dépensé, cliquer pour rendre") : t("disponible, cliquer pour dépenser"),
            ])}
            onClick={spent ? onRestore : onSpend}
            className={cx(
              "h-4 w-4 rounded-full border-2 border-highlight transition-colors",
              spent ? "bg-highlight" : "bg-transparent hover:bg-surface-2",
            )}
          />
        );
      })}
    </span>
  );
}
