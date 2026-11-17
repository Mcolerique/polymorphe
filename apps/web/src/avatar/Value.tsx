import type { Computed } from "@polymorphe/core";
import { ComputedValue } from "../ComputedValue.tsx";
import { useAvatarSheet } from "./context.ts";
import { sourceLabel } from "./labels.ts";

/** Une valeur calculée de la fiche : détail du calcul et valeur forcée. */
export function Value({
  computed,
  target,
  label,
  className,
}: {
  computed: Computed;
  /** Cible de la valeur forcée. Absent : non forçable. */
  target?: string;
  label: string;
  className?: string;
}) {
  const { find, dispatch } = useAvatarSheet();
  return (
    <ComputedValue
      computed={computed}
      label={label}
      describe={(source) => sourceLabel(find, source)}
      onOverride={target ? (value) => dispatch({ type: "setOverride", target, value }) : undefined}
      {...(className && { className })}
    />
  );
}
