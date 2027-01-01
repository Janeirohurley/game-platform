"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import { formatDate, ZONE_HOURS } from "@/lib/admin/format";
import { removeImportAction } from "@/lib/backup/actions";
import type { Copy } from "@/lib/backup/types";
import { cn } from "cn";
import { useAdminAction } from "../modal";
import { BUTTON_MAUVE, BUTTON_PINK, FIELD, HINT, LABEL, LINES, Pill, SMALL } from "../ui";
import { GoBack } from "./go-back";
import { KINDS, sizeText } from "./texts";

const PAGE = 10;

export function Copies({ copies, places }: { copies: Copy[]; places: Record<string, string> }) {
  const [until, setUntil] = useState("");
  const [shown, setShown] = useState(PAGE);
  // The field has no zone: what is typed is the hour of Burundi.
  const limit = until ? new Date(`${until}:59Z`).getTime() - ZONE_HOURS * 3_600_000 : Infinity;
  const found = copies.filter(({ at }) => Date.parse(at) <= limit);
  return (
    <>
      <div className="mt-3 flex flex-wrap items-end gap-2.5">
        <div className="min-w-0 flex-1 basis-60 sm:max-w-80">
          <label htmlFor="copy-until" className={LABEL}>
            Revenir à quelle date ?
          </label>
          <input id="copy-until" type="datetime-local" value={until} onChange={(event) => setUntil(event.target.value)} className={cn(FIELD, "mt-1.5 h-12")} />
        </div>
        {until && (
          <button type="button" onClick={() => setUntil("")} className={cn(BUTTON_MAUVE, "h-12 px-4 text-[15px]")}>
            Tout voir
          </button>
        )}
        <ImportFile />
      </div>
      <p aria-live="polite" className={cn(HINT, "mt-1.5")}>
        {until && (found.length ? "La première de la liste est la plus proche avant cette date." : "Aucune copie avant cette date.")}
      </p>
      <ul className={cn(LINES, "mt-1")} aria-label="Copies">
        {found.slice(0, shown).map((copy) => (
          <li key={copy.name} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3">
            <div className="min-w-0 flex-1 basis-64">
              <span className="flex flex-wrap items-center gap-2">
                <strong className="text-base font-bold">{formatDate(new Date(copy.at))}</strong>
                <Pill tone={copy.kind === "auto" ? "grey" : "mauve"}>{KINDS[copy.kind]}</Pill>
              </span>
              <span className={cn(HINT, "block break-words")}>
                {sizeText(copy.size)}, {copy.places.map((place) => places[place] ?? place).join(", ")}
              </span>
            </div>
            <div className="flex flex-wrap gap-2">
              <a href={`/api/admin/backup/file?name=${encodeURIComponent(copy.name)}`} download={copy.name} className={cn(BUTTON_MAUVE, SMALL)} aria-label={`Télécharger la copie du ${formatDate(new Date(copy.at))}`}>
                Télécharger
              </a>
              {copy.kind === "import" && <RemoveImport name={copy.name} />}
              <GoBack copy={copy} className={cn(BUTTON_PINK, SMALL)}>
                Revenir
              </GoBack>
            </div>
          </li>
        ))}
      </ul>
      {found.length > shown && (
        <button type="button" onClick={() => setShown(shown + 30)} className={cn(BUTTON_MAUVE, "mt-2 h-11 w-full text-[15px]")}>
          Voir plus ({found.length - shown})
        </button>
      )}
    </>
  );
}

function RemoveImport({ name }: { name: string }) {
  const { pending, run } = useAdminAction();
  return (
    <button type="button" disabled={pending} onClick={() => void run(() => removeImportAction(name))} className={cn(BUTTON_MAUVE, SMALL)}>
      Enlever
    </button>
  );
}

function ImportFile() {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  async function send(file: File) {
    setBusy(true);
    const answer = (await fetch("/api/admin/backup/file", { method: "POST", body: file })
      .then((response) => response.json())
      .catch(() => null)) as { ok: boolean; message: string } | null;
    setBusy(false);
    if (answer?.ok) {
      toast.success(answer.message);
      router.refresh();
    } else toast.error(answer?.message ?? "L’import n’a pas marché. Réessaie.");
  }
  return (
    <>
      <input
        ref={input}
        type="file"
        accept=".age"
        hidden
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file) void send(file);
        }}
      />
      <button type="button" disabled={busy} onClick={() => input.current?.click()} className={cn(BUTTON_MAUVE, "h-12 px-4 text-[15px] max-sm:w-full")}>
        {busy ? "On vérifie le fichier…" : "Importer un fichier"}
      </button>
    </>
  );
}
