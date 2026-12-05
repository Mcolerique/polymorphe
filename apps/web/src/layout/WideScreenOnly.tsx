/**
 * Pages réservées aux grands écrans (le workshop) : sur téléphone, un message
 * remplace la page, avec de quoi forcer le mode complet.
 */
import { Link, Outlet } from "react-router";
import { Button, Card } from "../ui.tsx";
import { t } from "../translate.ts";
import { setForcedFull, useScreenMode } from "./consultation.tsx";

export function WideScreenOnly() {
  const { consultation } = useScreenMode();
  if (!consultation) return <Outlet />;
  return (
    <main className="mx-auto flex max-w-md flex-col gap-3 p-4">
      <Card className="flex flex-col gap-3">
        <h1 className="pm-display text-lg font-bold">{t("Workshop")}</h1>
        <p className="text-sm text-ink-soft">
          {t(
            "Le workshop sert à créer du contenu : il demande un écran plus large. Sur téléphone, les fiches restent consultables.",
          )}
        </p>
        <div className="flex flex-wrap gap-2">
          <Link to="/" className="text-sm underline">
            {t("← Personnages")}
          </Link>
          <span className="flex-1" />
          <Button onClick={() => setForcedFull(true)}>{t("Mode complet")}</Button>
        </div>
      </Card>
    </main>
  );
}
