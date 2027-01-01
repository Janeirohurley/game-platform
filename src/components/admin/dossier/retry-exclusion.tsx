"use client";

import { finishExclusionAction } from "@/lib/admin/dossier-actions";
import { useSend } from "./window-parts";

/** What the clock does every minute, now. */
export function RetryExclusion({ userId, className }: { userId: string; className: string }) {
  const { busy, error, send } = useSend();
  return (
    <>
      {error && <p role="alert">{error}</p>}
      <button type="button" disabled={busy} className={className} onClick={() => void send(() => finishExclusionAction(userId))}>
        {busy ? "Un instant…" : "Réessayer maintenant"}
      </button>
    </>
  );
}
