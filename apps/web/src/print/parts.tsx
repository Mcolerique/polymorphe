/**
 * Briques des fiches à imprimer : feuilles, encadrés, grandes valeurs, cases
 * à cocher, lignes d'écriture.
 *
 * Chaque jeu reprend l'organisation de sa feuille de personnage officielle
 * (où se trouve quoi), avec les couleurs et les polices de son thème : rien
 * n'est copié des feuilles elles-mêmes (dessins, logos, cadres).
 *
 * Une fiche imprimée se lit sans rien cliquer : pas de détail dépliable, pas
 * de champ. Ce qui bouge en partie (PV, emplacements, fatigue…) s'imprime en
 * cases, cochées selon l'état du personnage, pour continuer au crayon. Un
 * texte vide laisse des lignes à remplir à la main.
 */
import type { ReactNode } from "react";
import { cx } from "../ui.tsx";

/**
 * Une page de la fiche. À l'écran, une feuille A4 ; à l'impression, une page
 * à part. `landscape` la met à l'italienne (page nommée `landscape`, déclarée
 * dans index.css), comme la feuille de Cyberpunk RED.
 */
export function Paper({
  landscape = false,
  fill = false,
  className,
  children,
}: {
  landscape?: boolean;
  /**
   * La page tient sur une feuille, que son contenu remplit en hauteur (les
   * encadrés `flex-1` s'étirent jusqu'en bas). Sans `fill`, le contenu
   * continue sur les pages suivantes s'il le faut.
   */
  fill?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section
      className={cx(
        "mx-auto mb-6 bg-surface p-[10mm] text-ink shadow-lg",
        landscape ? "min-h-[210mm] w-[297mm] [page:landscape]" : "min-h-[297mm] w-[210mm]",
        // Hauteur imprimable d'une feuille : A4 moins les marges de @page
        // (un peu moins, pour ne jamais déborder sur une page blanche).
        fill && "flex flex-col",
        fill && (landscape ? "print:h-[188mm]" : "print:h-[275mm]"),
        // À l'impression, les marges de @page remplacent celles de la feuille.
        "print:m-0 print:min-h-0 print:w-auto print:break-after-page print:bg-transparent print:p-0 print:shadow-none print:last:break-after-auto",
        className,
      )}
    >
      {children}
    </section>
  );
}

/**
 * Un champ d'identité : sa valeur au-dessus d'un trait, le libellé dessous,
 * comme sur une feuille papier. Vide, il reste à remplir à la main.
 */
export function Field({
  label,
  value,
  className,
}: {
  label: string;
  value?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cx("min-w-0", className)}>
      <div className="min-h-5 truncate border-b border-line-strong text-sm">{value}</div>
      <div className="text-[0.6rem] tracking-wide text-muted uppercase">{label}</div>
    </div>
  );
}

/**
 * Encadré titré. Le titre va en haut, ou en bas comme sur la feuille D&D.
 * L'encadré ne se coupe pas d'une page à l'autre, sauf `breakable`.
 */
export function Box({
  title,
  aside,
  titleAt = "top",
  className,
  breakable = false,
  children,
}: {
  title: ReactNode;
  /** Précision à droite du titre : « DD 14 · attaque +6 ». */
  aside?: ReactNode;
  titleAt?: "top" | "bottom";
  className?: string;
  /** Les longues listes (capacités, sorts) peuvent continuer sur la page suivante. */
  breakable?: boolean;
  children?: ReactNode;
}) {
  const heading = (
    <h2
      className={cx(
        "pm-display flex items-baseline justify-between gap-2 text-[0.65rem] font-semibold tracking-wide text-accent uppercase",
        titleAt === "top" ? "mb-1" : "mt-auto justify-center pt-1 text-center",
      )}
    >
      <span>{title}</span>
      {aside && <span className="font-normal tracking-normal text-muted normal-case">{aside}</span>}
    </h2>
  );
  return (
    <section
      className={cx(
        "flex flex-col rounded-card border border-line-strong px-2 py-1.5",
        !breakable && "break-inside-avoid",
        className,
      )}
    >
      {titleAt === "top" && heading}
      {children}
      {titleAt === "bottom" && heading}
    </section>
  );
}

/** Une grande valeur encadrée, son libellé dessous (CA, initiative…) ou dessus. */
export function Stat({
  label,
  value,
  detail,
  labelAt = "bottom",
  className,
}: {
  label: string;
  value: ReactNode;
  /** Petite valeur sous la grande : le score sous le modificateur. */
  detail?: ReactNode;
  labelAt?: "top" | "bottom";
  className?: string;
}) {
  const caption = (
    <span className="text-[0.55rem] leading-tight font-semibold tracking-wide text-muted uppercase">
      {label}
    </span>
  );
  return (
    <div
      className={cx(
        "flex break-inside-avoid flex-col items-center justify-center rounded-card border border-line-strong px-1 py-1 text-center",
        className,
      )}
    >
      {labelAt === "top" && caption}
      <span className="font-numeric text-2xl leading-tight font-semibold tabular-nums">
        {value}
      </span>
      {detail !== undefined && (
        <span className="rounded-full border border-line-strong px-2 text-xs tabular-nums">
          {detail}
        </span>
      )}
      {labelAt === "bottom" && caption}
    </div>
  );
}

/**
 * Une rangée de cases : `filled` cases cochées sur `max`. Sert aux
 * emplacements, utilisations, fatigue… `label` les décrit aux lecteurs d'écran.
 */
export function Checks({
  max,
  filled = 0,
  label,
  shape = "square",
}: {
  max: number;
  filled?: number;
  label: string;
  shape?: "square" | "round" | "diamond";
}) {
  return (
    <span role="img" aria-label={`${label} : ${filled} / ${max}`} className="inline-flex gap-0.5">
      {Array.from({ length: max }, (_, index) => (
        <span
          key={index}
          className={cx(
            "inline-block h-3 w-3 border border-ink-soft",
            shape === "round" && "rounded-full",
            shape === "diamond" && "mx-0.5 rotate-45",
            index < filled && "bg-ink-soft",
          )}
        />
      ))}
    </span>
  );
}

/** Une case cochée ou non devant un libellé : état, statut, origine… */
export function Tick({
  checked,
  label,
  children,
}: {
  checked: boolean;
  /** Ce que la case représente, pour les lecteurs d'écran. */
  label: string;
  children: ReactNode;
}) {
  return (
    <li className="flex items-baseline gap-1.5 py-px">
      <span
        role="img"
        aria-label={`${label} : ${checked ? "✓" : "—"}`}
        className={cx(
          "inline-block h-2.5 w-2.5 shrink-0 border border-ink-soft",
          checked && "bg-ink-soft",
        )}
      />
      <span className="min-w-0">{children}</span>
    </li>
  );
}

/** Une ligne « libellé … valeur », pour les listes serrées. */
export function Row({
  label,
  value,
  detail,
  className,
}: {
  label: ReactNode;
  value?: ReactNode;
  /** Précision discrète après le libellé. */
  detail?: ReactNode;
  className?: string;
}) {
  return (
    <li
      className={cx(
        "flex items-baseline justify-between gap-2 border-b border-line py-px last:border-b-0",
        className,
      )}
    >
      <span className="min-w-0">
        {label}
        {detail && <span className="ml-1 text-[0.65rem] text-muted">{detail}</span>}
      </span>
      {value !== undefined && <span className="shrink-0 tabular-nums">{value}</span>}
    </li>
  );
}

/** Lignes vides, pour écrire à la main. */
export function Lines({ count }: { count: number }) {
  return (
    <div aria-hidden>
      {Array.from({ length: count }, (_, index) => (
        <div key={index} className="h-5 border-b border-line" />
      ))}
    </div>
  );
}

/**
 * Un texte libre du personnage, ses retours à la ligne gardés. Vide, il
 * laisse `blank` lignes à remplir à la main.
 */
export function Text({ value, blank = 0 }: { value: string; blank?: number }) {
  if (!value.trim()) return blank > 0 ? <Lines count={blank} /> : null;
  return <p className="text-xs whitespace-pre-line">{value}</p>;
}

/**
 * Une entrée décrite (capacité, sort, manœuvre) : nom en gras, précision,
 * puis son texte en petit. Ne se coupe pas d'une colonne à l'autre.
 */
export function Described({
  name,
  detail,
  children,
}: {
  name: ReactNode;
  detail?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <article className="mb-1.5 break-inside-avoid text-xs">
      <h3 className="font-semibold">
        {name}
        {detail && <span className="ml-1 font-normal text-muted">{detail}</span>}
      </h3>
      {children && <div className="whitespace-pre-line text-ink-soft">{children}</div>}
    </article>
  );
}

/** Titre d'une partie hors encadré : grand, dans la police du jeu. */
export function Heading({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <h2
      className={cx(
        "pm-display mb-1 break-after-avoid text-lg leading-tight font-bold text-accent",
        className,
      )}
    >
      {children}
    </h2>
  );
}
