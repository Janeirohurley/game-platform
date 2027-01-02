"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";

import { ARCADE_FONTS } from "@/components/arcade-fonts";
import { checkConnection, useConnection, type Connection } from "@/lib/connection";
import { cn } from "cn";

const TEXTS: Record<Exclude<Connection, "ok">, string> = {
  offline: "Tu es hors connexion. Vérifie ton Wi-Fi ou tes données mobiles.",
  away: "Game Arena ne répond pas. Ton réseau est peut-être faible.",
  server: "Game Arena redémarre. Ta connexion marche, attends un moment.",
};

/** A match says it in its own way, and a game on this device goes on without the site. */
const IN_GAME = /^\/games\/[^/]+\/(play|join|local)/;

/**
 * Above the page that stays on the screen, with all that was written in it.
 * A page that cannot be opened gives way to public/offline.html.
 */
export function ConnectionBar() {
  const router = useRouter();
  const inGame = IN_GAME.test(usePathname());
  const connection = useConnection();
  const [busy, setBusy] = useState(false);
  const wasDown = useRef(false);

  // Back: the page reads its data again, and the server looks at the session again.
  useEffect(() => {
    if (connection !== "ok") wasDown.current = true;
    else if (wasDown.current) {
      wasDown.current = false;
      if (!inGame) router.refresh();
    }
  }, [connection, inGame, router]);

  if (connection === "ok" || inGame) return null;

  async function retry() {
    setBusy(true);
    await checkConnection();
    setBusy(false);
  }

  return (
    <aside
      lang="fr"
      aria-label="Connexion"
      className={cn(
        ARCADE_FONTS,
        "sticky top-0 z-40 flex items-center justify-center gap-3 bg-[#fff0bf] pt-[calc(0.375rem+env(safe-area-inset-top))] pr-[calc(0.75rem+env(safe-area-inset-right))] pb-1.5 pl-[calc(0.75rem+env(safe-area-inset-left))] text-[15px] leading-[1.25] font-semibold text-[#5c3e00]",
      )}
    >
      <i aria-hidden className="size-2.5 shrink-0 rounded-full bg-[#b87c00]" />
      <p role="status" className="min-w-0 max-sm:flex-1">
        {TEXTS[connection]}
      </p>
      <button
        type="button"
        onClick={retry}
        disabled={busy}
        className="min-h-11 min-w-[108px] shrink-0 cursor-pointer rounded-xl bg-[#14102b] px-4 font-bold text-white outline-[#5b3fd0] focus-visible:outline-3 focus-visible:outline-offset-2 disabled:cursor-wait disabled:opacity-60"
      >
        {busy ? "On vérifie…" : "Réessayer"}
      </button>
    </aside>
  );
}
