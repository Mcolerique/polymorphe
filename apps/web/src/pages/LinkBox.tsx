/**
 * Un lien à transmettre soi-même (réinitialisation du mot de passe, table
 * d'une campagne), avec un bouton pour le copier.
 */
import { useState } from "react";
import { Button } from "../ui.tsx";
import { t } from "../translate.ts";

/** Lien à transmettre, avec un bouton pour le copier. */
export function LinkBox({ link }: { link: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
    } catch {
      // Copie refusée par le navigateur : le lien reste sélectionnable à la main.
    }
  };
  return (
    <div className="mt-2 flex flex-wrap items-center gap-2 rounded-field bg-surface-2 p-2 text-sm">
      <code className="min-w-0 flex-1 break-all">{link}</code>
      <Button onClick={copy}>{copied ? t("Copié") : t("Copier")}</Button>
    </div>
  );
}
