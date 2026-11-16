import { useEffect, useState } from "react";
import type { Computed } from "@polymorphe/core";
import { signed } from "../i18n.ts";
import { Button, CommitNumber, cx } from "../ui.tsx";
import { useSheet } from "./context.ts";
import { sourceLabel } from "./labels.ts";

/**
 * Une valeur calculée. Cliquer dessus ouvre le détail du calcul : chaque
 * contribution et sa source, et de quoi forcer la valeur à la main.
 */
export function Value({
  computed,
  target,
  label,
  format = String,
  className,
}: {
  computed: Computed;
  /** Cible de la valeur forcée (`ac`, `skill:stealth`). Absent : non forçable. */
  target?: string;
  /** Nom de la valeur, affiché en tête du détail. */
  label: string;
  format?: (value: number) => string;
  className?: string;
}) {
  const { find, dispatch } = useSheet();
  const [open, setOpen] = useState(false);

  // Échap referme le détail.
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <span className="relative inline-block">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        aria-label={`${label} : ${format(computed.total)}. Voir le détail du calcul`}
        className={cx(
          "rounded px-1 tabular-nums hover:bg-neutral-200/70",
          computed.overridden && "underline decoration-dotted underline-offset-4",
          className,
        )}
      >
        {format(computed.total)}
      </button>
      {open && (
        <>
          {/* Voile invisible : un clic en dehors referme le détail. */}
          <button
            type="button"
            aria-label="Fermer le détail"
            className="fixed inset-0 z-10 cursor-default"
            onClick={() => setOpen(false)}
          />
          <div className="absolute top-full right-0 z-20 mt-1 w-64 rounded-lg border border-neutral-300 bg-white p-3 text-left text-sm font-normal shadow-lg">
            <p className="mb-1 font-semibold">
              {label} {format(computed.total)}
            </p>
            <ul>
              {computed.parts.map((part, index) => (
                <li key={index} className="flex justify-between gap-2 text-neutral-600">
                  <span>{sourceLabel(find, part.source)}</span>
                  {/* La première ligne est la base du calcul, les suivantes s'y ajoutent. */}
                  <span className="tabular-nums">
                    {index === 0 ? part.value : signed(part.value)}
                  </span>
                </li>
              ))}
              {computed.parts.length === 0 && <li className="text-neutral-500">Aucun bonus</li>}
            </ul>
            {target && (
              <div className="mt-2 flex items-center justify-between gap-2 border-t border-neutral-200 pt-2">
                <span className="text-xs text-neutral-500">
                  {computed.overridden ? "Valeur forcée" : "Forcer la valeur"}
                </span>
                <span className="flex items-center gap-1">
                  <CommitNumber
                    aria-label={`Valeur forcée pour ${label}`}
                    value={computed.total}
                    onCommit={(value) => dispatch({ type: "setOverride", target, value })}
                  />
                  {computed.overridden && (
                    <Button
                      variant="ghost"
                      onClick={() => dispatch({ type: "setOverride", target, value: null })}
                    >
                      Retirer
                    </Button>
                  )}
                </span>
              </div>
            )}
          </div>
        </>
      )}
    </span>
  );
}
