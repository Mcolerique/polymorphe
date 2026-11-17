/**
 * Petits composants d'interface partagés par les pages.
 */
import { useState, type ButtonHTMLAttributes, type ReactNode } from "react";

/** Assemble des classes CSS en ignorant les valeurs vides. */
export function cx(...classes: (string | false | null | undefined)[]): string {
  return classes.filter(Boolean).join(" ");
}

export function Button({
  variant = "secondary",
  className,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "secondary" | "ghost" }) {
  return (
    <button
      type="button"
      {...props}
      className={cx(
        "inline-flex items-center justify-center gap-1 rounded-md px-2.5 py-1 text-sm transition-colors",
        "disabled:cursor-not-allowed disabled:opacity-40",
        variant === "primary" && "bg-neutral-900 text-white hover:bg-neutral-700",
        variant === "secondary" && "border border-neutral-300 bg-white hover:bg-neutral-100",
        variant === "ghost" && "hover:bg-neutral-200/70",
        className,
      )}
    />
  );
}

export function Card({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <section className={cx("rounded-xl border border-neutral-200 bg-white p-3", className)}>
      {children}
    </section>
  );
}

export function SectionTitle({ children, aside }: { children: ReactNode; aside?: ReactNode }) {
  return (
    <h3 className="mt-4 mb-1 flex items-baseline justify-between text-xs font-semibold tracking-wide text-neutral-500 uppercase first:mt-0">
      <span>{children}</span>
      {aside && <span className="font-normal tracking-normal normal-case">{aside}</span>}
    </h3>
  );
}

const fieldClass =
  "rounded-md border border-neutral-300 bg-white px-2 py-1 text-sm focus:border-neutral-500 focus:outline-none";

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
  const commit = () => {
    if (draft !== null && draft !== value) onCommit(draft);
    setDraft(null);
  };
  return (
    <input
      {...props}
      className={cx(fieldClass, className)}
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

/** Champ numérique entier, validé à la sortie du champ ou sur Entrée. */
export function CommitNumber({
  value,
  onCommit,
  className,
  ...props
}: {
  value: number;
  onCommit(value: number): void;
  className?: string;
  min?: number;
  max?: number;
  "aria-label"?: string;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const commit = () => {
    const parsed = draft === null ? Number.NaN : Number.parseInt(draft, 10);
    if (Number.isFinite(parsed) && parsed !== value) onCommit(parsed);
    setDraft(null);
  };
  return (
    <input
      {...props}
      type="number"
      className={cx(fieldClass, "w-16 text-right tabular-nums", className)}
      value={draft ?? String(value)}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={commit}
      onKeyDown={(event) => {
        if (event.key === "Enter") event.currentTarget.blur();
        if (event.key === "Escape") setDraft(null);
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
            aria-label={`${label} ${index + 1} sur ${max} : ${spent ? "dépensé, cliquer pour rendre" : "disponible, cliquer pour dépenser"}`}
            onClick={spent ? onRestore : onSpend}
            className={cx(
              "h-4 w-4 rounded border transition-colors",
              spent
                ? "border-neutral-300 bg-neutral-300 hover:bg-neutral-200"
                : "border-neutral-500 bg-white hover:bg-neutral-100",
            )}
          />
        );
      })}
    </span>
  );
}
