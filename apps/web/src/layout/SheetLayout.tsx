/**
 * Mise en page commune aux fiches des trois jeux.
 *
 * - Grand écran : bandeau, messages, valeurs vitales, puis deux colonnes : les
 *   caractéristiques (`aside`) à gauche, les onglets à droite.
 * - Téléphone : une seule colonne ; les caractéristiques deviennent le premier
 *   onglet, et la barre d'onglets se fixe en bas de l'écran, à portée de pouce.
 * - Consultation (téléphone sans mode complet) : tout est en lecture, sauf les
 *   valeurs vitales, les onglets marqués `editable` et ce qu'une fiche enveloppe
 *   elle-même dans `<Editable>`. Les onglets `hideInConsultation` disparaissent.
 */
import type { ComponentType, ReactNode } from "react";
import { Card, cx } from "../ui.tsx";
import { Editable, Lockable, useScreenMode } from "./consultation.tsx";
import { ScreenModeBanner } from "./ScreenModeBanner.tsx";

export type SheetTab = {
  id: string;
  label: string;
  Panel: ComponentType;
  /** Onglet de partie : modifiable même en consultation. */
  editable?: boolean;
  /** Onglet de construction : sans objet en consultation, il est masqué. */
  hideInConsultation?: boolean;
};

/** Identifiant de l'onglet des caractéristiques, sur téléphone seulement. */
const ASIDE_TAB = "aside";

export function SheetLayout({
  header,
  notices,
  vitals,
  aside,
  asideLabel,
  tabs,
  tab,
  onTabChange,
}: {
  header: ReactNode;
  notices: ReactNode;
  /** Valeurs vitales (PV, jauges…) : toujours modifiables, toujours visibles. */
  vitals: ReactNode;
  /** Colonne de gauche sur grand écran : caractéristiques, compétences. */
  aside: ReactNode;
  /** Nom de l'onglet qui reprend `aside` sur téléphone. */
  asideLabel: string;
  tabs: readonly SheetTab[];
  tab: string;
  onTabChange(id: string): void;
}) {
  const { narrow, consultation } = useScreenMode();
  const visible = tabs.filter((candidate) => !(consultation && candidate.hideInConsultation));
  // Sur téléphone, les caractéristiques passent en premier onglet.
  const all: { id: string; label: string }[] = narrow
    ? [{ id: ASIDE_TAB, label: asideLabel }, ...visible]
    : visible;
  // Un onglet devenu invisible (écran élargi, consultation) laisse place au premier.
  const current = all.find((candidate) => candidate.id === tab) ?? all[0];
  const active = visible.find((candidate) => candidate.id === current?.id);

  const panel = active ? (
    active.editable ? (
      <Editable>
        <active.Panel />
      </Editable>
    ) : (
      <active.Panel />
    )
  ) : (
    aside
  );

  const tabList = (
    <div
      role="tablist"
      className={cx(
        "flex",
        narrow
          ? // Barre du bas : défile horizontalement s'il y a trop d'onglets.
            "fixed inset-x-0 bottom-0 z-30 overflow-x-auto border-t border-line bg-surface pb-[env(safe-area-inset-bottom)]"
          : "-mx-3 -mt-3 mb-3 flex-wrap border-b border-line px-1",
      )}
    >
      {all.map(({ id, label }) => (
        <button
          key={id}
          type="button"
          role="tab"
          aria-selected={current?.id === id}
          onClick={() => onTabChange(id)}
          className={cx(
            "text-sm",
            narrow
              ? "min-h-14 shrink-0 grow border-t-2 px-3 font-semibold"
              : "border-b-2 px-3 py-2",
            current?.id === id
              ? cx("border-accent", narrow ? "text-accent" : "font-semibold")
              : "border-transparent text-muted hover:text-ink",
          )}
        >
          {label}
        </button>
      ))}
    </div>
  );

  return (
    <Lockable locked={consultation}>
      {/* Sur téléphone, une marge basse laisse la place à la barre d'onglets. */}
      <main className={cx("mx-auto flex max-w-7xl flex-col gap-3 p-4", narrow && "px-3 pb-24")}>
        {header}
        <ScreenModeBanner />
        {notices}
        <Editable>{vitals}</Editable>
        {narrow ? (
          <>
            <div role="tabpanel">{active ? <Card>{panel}</Card> : panel}</div>
            {tabList}
          </>
        ) : (
          <div className="grid grid-cols-1 items-start gap-3 lg:grid-cols-2">
            {aside}
            <Card>
              {tabList}
              <div role="tabpanel">{panel}</div>
            </Card>
          </div>
        )}
      </main>
    </Lockable>
  );
}
