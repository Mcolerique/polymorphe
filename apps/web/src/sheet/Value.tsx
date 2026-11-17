import type { Computed } from "@polymorphe/core";
import { ComputedValue } from "../ComputedValue.tsx";
import { useSheet } from "./context.ts";
import { sourceLabel } from "./labels.ts";

/**
 * Une valeur calculée de la fiche D&D 5e : le détail du calcul nomme les
 * sources avec le contenu de la fiche, et la valeur forcée passe par l'action
 * `setOverride`.
 */
export function Value({
  computed,
  target,
  label,
  format,
  className,
}: {
  computed: Computed;
  /** Cible de la valeur forcée (`ac`, `skill:stealth`). Absent : non forçable. */
  target?: string;
  label: string;
  format?: (value: number) => string;
  className?: string;
}) {
  const { find, dispatch } = useSheet();
  return (
    <ComputedValue
      computed={computed}
      label={label}
      describe={(source) => sourceLabel(find, source)}
      onOverride={target ? (value) => dispatch({ type: "setOverride", target, value }) : undefined}
      {...(format && { format })}
      {...(className && { className })}
    />
  );
}
