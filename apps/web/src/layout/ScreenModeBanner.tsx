/**
 * Bandeau des écrans étroits : dit si la page est en consultation et permet de
 * passer au mode complet (ou d'en revenir). Rien ne s'affiche sur grand écran.
 */
import { Button } from "../ui.tsx";
import { t } from "../translate.ts";
import { Editable, setForcedFull, useScreenMode } from "./consultation.tsx";

export function ScreenModeBanner({
  consultationText = t("Consultation : seules les valeurs de partie se modifient."),
}: {
  /** Ce qui reste possible en consultation, propre à la page. */
  consultationText?: string;
}) {
  const { narrow, consultation } = useScreenMode();
  if (!narrow) return null;
  return (
    <div className="flex items-center justify-between gap-2 rounded-card bg-surface-2 px-3 py-2 text-sm">
      <span className="text-muted">
        {consultation ? consultationText : t("Mode complet sur petit écran.")}
      </span>
      {/* Le bouton reste actif même dans une zone verrouillée. */}
      <Editable>
        <Button className="shrink-0" onClick={() => setForcedFull(consultation)}>
          {consultation ? t("Mode complet") : t("Consultation")}
        </Button>
      </Editable>
    </div>
  );
}
