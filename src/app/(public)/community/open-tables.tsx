"use client";

import Image from "next/image";
import Link from "next/link";

import { BUTTON, BUTTON_YELLOW } from "@/components/arcade-styles";
import {
  gameName,
  getGameById,
  isGamePlayableOnline,
  listGames,
} from "@/lib/games/registry";
import type { OpenTable } from "@/lib/realtime/open-tables";
import { useOpenTables } from "@/lib/realtime/use-open-tables";
import { cn } from "cn";

const ONLINE_GAMES = listGames()
  .filter((game) => isGamePlayableOnline(game.slug))
  .map((game) => game.id);

/** shortcut: 11 tables at most, paginate if the site gets that busy. */
const MAX_TABLES = 11;

const LILITA = "font-(family-name:--font-lilita)";
const CARD = "min-h-[132px] rounded-[20px] p-4";
const SMALL_BUTTON = "h-10 rounded-xl px-5 text-lg";

const PAWN_COLORS = ["#12a35a", "#f6b71c", "#e23a2b", "#1f7fe0"];

function Seats({ seated, free }: { seated: number; free: number }) {
  return (
    <>
      <span className="sr-only">
        {seated} {seated > 1 ? "joueurs assis" : "joueur assis"}
        {free > 0 && `, ${free} ${free > 1 ? "places libres" : "place libre"}`}
      </span>
      <span aria-hidden className="flex flex-wrap items-center gap-1">
        {Array.from({ length: seated }, (_, index) => (
          <svg
            key={index}
            viewBox="0 0 20 24"
            className="h-6 w-5"
            fill={PAWN_COLORS[index % PAWN_COLORS.length]}
          >
            <circle cx="10" cy="6" r="5.5" />
            <path d="M7 10h6c.5 5 2 8 5 10.500 0 3-3 3.500-8 3.500s-8-.5-8-3.500C5 18 6.500 15 7 10z" />
          </svg>
        ))}
        {Array.from({ length: free }, (_, index) => (
          <span
            key={index}
            className="size-5 rounded-full border-2 border-dashed border-white/60"
          />
        ))}
      </span>
    </>
  );
}

function TableCard({ table }: { table: OpenTable }) {
  const game = getGameById(table.gameId);
  if (!game) return null;

  const name = gameName(game);
  const action = table.free > 0 ? "Jouer" : "Regarder";

  return (
    <li className={cn(CARD, "flex items-center gap-4 bg-[#2f1f70]")}>
      <span className="relative grid size-[84px] shrink-0 place-items-center">
        {game.art ? (
          <Image
            src={game.art}
            alt=""
            fill
            sizes="84px"
            className="object-contain"
          />
        ) : (
          <span aria-hidden className={cn(LILITA, "text-4xl opacity-60")}>
            {game.icon ?? name.slice(0, 2).toUpperCase()}
          </span>
        )}
      </span>

      <div className="flex min-w-0 flex-1 flex-col items-start gap-1.5">
        <h3 className={cn(LILITA, "text-xl leading-tight")}>{name}</h3>
        <Seats seated={table.seated} free={table.free} />
        {/* The invitation page offers both: take a seat or watch. */}
        <Link
          href={`/games/${game.slug}/join/${encodeURIComponent(table.roomId)}`}
          aria-label={`${action} : ${name}`}
          className={cn(
            BUTTON,
            SMALL_BUTTON,
            "mb-1 mt-1",
            table.free > 0
              ? [BUTTON_YELLOW, "shadow-[0_4px_0_#b87c00]"]
              : "bg-white shadow-[0_4px_0_#a79fc9]",
          )}
        >
          {action}
        </Link>
      </div>
    </li>
  );
}

function OpenATable() {
  return (
    <Link
      href="/games"
      className={cn(
        BUTTON,
        BUTTON_YELLOW,
        SMALL_BUTTON,
        "mb-1 shrink-0 shadow-[0_4px_0_#b87c00]",
      )}
    >
      Ouvrir une table
    </Link>
  );
}

export function OpenTables() {
  const { status, tables } = useOpenTables(ONLINE_GAMES);

  if (tables.length === 0) {
    return (
      <div
        className={cn(
          CARD,
          "flex flex-col items-center justify-center gap-4 border-2 border-dashed border-white/40 text-center",
        )}
      >
        <p role="status" className="text-lg">
          {status === "loading"
            ? "On cherche les tables ouvertes…"
            : status === "error"
              ? "Les tables ne répondent pas pour l’instant. On réessaie tout seul."
              : "Personne à table pour l’instant. Ouvre la première."}
        </p>
        {status === "ready" && <OpenATable />}
      </div>
    );
  }

  return (
    <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
      {tables.slice(0, MAX_TABLES).map((table) => (
        <TableCard key={table.roomId} table={table} />
      ))}
      <li
        className={cn(
          CARD,
          "flex flex-col items-center justify-center gap-3 border-2 border-dashed border-white/40",
        )}
      >
        <p className="text-lg">Aucune ne te va ?</p>
        <OpenATable />
      </li>
    </ul>
  );
}
