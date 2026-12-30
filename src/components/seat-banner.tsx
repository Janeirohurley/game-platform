"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { useResilientSession } from "@/components/auth/use-resilient-session";
import { gamePicture, INK, LILITA } from "@/components/parties/party-card";
import { BUTTON_YELLOW } from "@/components/arcade-styles";
import { ofName } from "@/lib/games/paid";
import { gameName, getGameById } from "@/lib/games/registry";
import { useServerNow } from "@/lib/parties/use-now";
import { saveIntent } from "@/lib/realtime/intent";
import { useSeat } from "@/lib/realtime/use-seat";
import { cn } from "cn";

function TimeLeft({ until }: { until: number }) {
  const now = useServerNow(0);
  const seconds = Math.max(0, Math.ceil((until - now) / 1_000));
  return <>. Il te reste {seconds}&nbsp;s pour revenir</>;
}

/** On every page of the site while the player still has a seat at a table. */
export function SeatBanner() {
  const pathname = usePathname();
  const { session } = useResilientSession();
  const seat = useSeat(Boolean(session));
  const game = seat && getGameById(seat.gameId);
  if (!seat || !game) return null;

  const name = gameName(game);
  const href = `/games/${game.slug}/play`;
  return (
    <aside
      aria-label="Ta partie en cours"
      className="flex items-center gap-3 bg-[#fffdf7] px-3 py-[9px] text-[15px] leading-[1.2] text-[#14102b] md:justify-center md:gap-[18px] md:px-8 md:py-2.5 md:text-base"
    >
      {gamePicture(game.id, "w-10 shrink-0")}
      <p className="min-w-0 flex-1 md:flex-none">
        <strong className="block font-bold">
          {/^[aeiouéèê]/i.test(name) ? `Ta partie d’${name}` : `Ta partie de ${name}`} continue
        </strong>
        <span className="block text-[13.5px] text-[#6b6380] wrap-anywhere">
          {seat.hostName ? `Table ${ofName(seat.hostName)}, ` : ""}
          {seat.players} {seat.players > 1 ? "joueurs" : "joueur"}
          {seat.until !== null && <TimeLeft until={seat.until} />}
        </span>
      </p>
      <Link
        href={href}
        // The page of the game may be the one on screen: it listens.
        onClick={(event) => {
          if (event.metaKey || event.ctrlKey || event.shiftKey) return;
          saveIntent({ roomId: seat.roomId, mode: "play" });
          if (pathname === href) event.preventDefault();
        }}
        className={cn(
          BUTTON_YELLOW,
          LILITA,
          INK,
          "mb-1 flex min-h-11 shrink-0 items-center rounded-xl px-4 text-[17px] shadow-[0_4px_0_#b87c00] md:px-[26px]",
        )}
      >
        Revenir
      </Link>
    </aside>
  );
}
