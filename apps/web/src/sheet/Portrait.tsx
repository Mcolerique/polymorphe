/**
 * Portrait d'un personnage, commun à toutes les fiches.
 *
 * Cliquer (ou déposer une image) ouvre le choix d'un fichier. L'image est
 * réduite dans le navigateur (512 pixels de côté au plus, JPEG) puis rangée
 * dans la fiche : pas de fichier à héberger, et la sauvegarde, l'annulation et
 * l'historique fonctionnent comme pour le reste.
 */
import { useRef, useState } from "react";
import { PORTRAIT_MAX_LENGTH } from "@polymorphe/core";
import { cx } from "../ui.tsx";
import { useLocked } from "../layout/consultation.tsx";
import { t } from "../translate.ts";

/** Plus grand côté de l'image enregistrée, en pixels. */
const MAX_SIZE = 512;

/**
 * Réduit une image et la convertit en JPEG intégré. Le fond est blanc pour
 * les images transparentes (le JPEG n'a pas de transparence).
 */
export async function imageToPortrait(file: Blob): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, MAX_SIZE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Canvas indisponible");
  context.fillStyle = "#fff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  // Qualité dégressive : une image très détaillée peut dépasser la limite.
  for (const quality of [0.85, 0.7, 0.5]) {
    const url = canvas.toDataURL("image/jpeg", quality);
    if (url.length <= PORTRAIT_MAX_LENGTH) return url;
  }
  throw new Error("Image trop lourde");
}

/** Initiales d'un nom, affichées quand il n'y a pas d'image. */
function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  return words
    .slice(0, 2)
    .map((word) => word[0]?.toUpperCase() ?? "")
    .join("");
}

export function Portrait({
  value,
  name,
  onChange,
  size = "md",
}: {
  /** L'image actuelle ; vide ou absente : pas de portrait. */
  value: string | undefined;
  /** Nom du personnage, pour les initiales et le texte alternatif. */
  name: string;
  /** Nouvelle image, ou chaîne vide pour la retirer. */
  onChange(value: string): void;
  /** `md` dans le bandeau des fiches, `lg` dans l'assistant de création. */
  size?: "md" | "lg";
}) {
  const input = useRef<HTMLInputElement>(null);
  const [state, setState] = useState<"idle" | "busy" | "failed">("idle");
  const [dragging, setDragging] = useState(false);
  const locked = useLocked();

  const load = async (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setState("failed");
      return;
    }
    setState("busy");
    try {
      onChange(await imageToPortrait(file));
      setState("idle");
    } catch {
      setState("failed");
    }
  };

  const frame = size === "lg" ? "h-32 w-32 text-3xl" : "h-14 w-14 text-lg";
  const picture = value ? (
    <img
      src={value}
      alt={name ? t("Portrait de {0}", [name]) : t("Portrait")}
      className="h-full w-full object-cover"
    />
  ) : (
    // « + » invite à ajouter une image : sans objet quand on ne peut pas la changer.
    <span aria-hidden>{initials(name) || (locked ? "" : "+")}</span>
  );

  // En consultation, le portrait s'affiche sans pouvoir être changé.
  if (locked) {
    return (
      <div
        className={cx(
          "flex shrink-0 items-center justify-center overflow-hidden rounded-card border border-line bg-surface-2 font-semibold text-faint",
          frame,
        )}
      >
        {picture}
      </div>
    );
  }
  return (
    <div className="flex items-center gap-2">
      <button
        type="button"
        title={value ? t("Changer le portrait") : t("Ajouter un portrait")}
        aria-label={value ? t("Changer le portrait") : t("Ajouter un portrait")}
        onClick={() => input.current?.click()}
        onDragOver={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(event) => {
          event.preventDefault();
          setDragging(false);
          void load(event.dataTransfer.files[0]);
        }}
        className={cx(
          "flex shrink-0 items-center justify-center overflow-hidden rounded-card border bg-surface-2 font-semibold text-faint",
          dragging ? "border-accent ring-2 ring-accent" : "border-line-strong",
          "hover:border-focus",
          frame,
        )}
      >
        {picture}
      </button>
      <input
        ref={input}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(event) => {
          void load(event.target.files?.[0]);
          // Permet de reprendre le même fichier après l'avoir retiré.
          event.target.value = "";
        }}
      />
      {size === "lg" && (
        <div className="flex flex-col items-start gap-1 text-sm">
          <button
            type="button"
            className="underline hover:text-ink"
            onClick={() => input.current?.click()}
          >
            {value ? t("Changer l'image") : t("Choisir une image")}
          </button>
          {value && (
            <button
              type="button"
              className="text-muted underline hover:text-ink"
              onClick={() => onChange("")}
            >
              {t("Retirer")}
            </button>
          )}
          <span className="text-xs text-muted">{t("ou déposez-la sur le cadre")}</span>
        </div>
      )}
      {state === "busy" && <span className="text-xs text-muted">{t("Chargement…")}</span>}
      {state === "failed" && (
        <span className="text-xs text-danger">{t("Image illisible ou trop lourde.")}</span>
      )}
    </div>
  );
}
