"use client";

import { useState } from "react";
import Link from "next/link";
import { Eye, Zap } from "lucide-react";

import { BUTTON, BUTTON_YELLOW, FOCUS } from "@/components/arcade-styles";
import { Pawn } from "@/components/pawn";
import { gameName, getGameBySlug } from "@/lib/games/registry";
import { freeSeats, seatsToTakeOver } from "@/lib/realtime/quick-play";
import { NO_STAKE, splitText, tokens } from "@/lib/games/stake";
import type { RoomListing } from "@/lib/realtime/types";
import { cn } from "cn";

import { AskCard } from "./ask-card";

const LILITA = "font-(family-name:--font-lilita)";

/** Tables one can sit at first, then the matches being played. */
const PHASE_ORDER: Record<string, number> = {
  waiting: 0,
  ready: 0,
  playing: 1,
  finished: 2,
};

const PHASE_TEXT: Record<string, string> = {
  playing: "La partie est en cours",
  finished: "La partie est finie",
};

const phaseOf = (room: RoomListing) => room.metadata?.phase ?? "waiting";

/** « Tables ouvertes » of one game. */
export function TableList({
  gameId,
  rooms,
  loading,
  listError,
  error,
  onQuickPlay,
  onAsk,
  onWatch,
}: {
  gameId: string;
  rooms: RoomListing[];
  loading: boolean;
  listError: string | null;
  /** What went wrong with the last try. */
  error: string | null;
  onQuickPlay: () => void;
  onAsk: (roomId: string) => void;
  onWatch: (roomId: string) => void;
}) {
  const game = getGameBySlug(gameId);
  /** The running match whose free seat the viewer wants. */
  const [takeOver, setTakeOver] = useState<string | null>(null);
  // The server keeps a deserted table for a while: nobody is left there to
  // accept a request.
  const tables = rooms
    .filter((room) => (room.metadata?.players ?? 0) > 0)
    .sort(
      (a, b) =>
        (PHASE_ORDER[phaseOf(a)] ?? 3) - (PHASE_ORDER[phaseOf(b)] ?? 3) ||
        a.roomId.localeCompare(b.roomId),
    );
  const open = tables.filter((room) => freeSeats(room) !== null).length;

  return (
    <div className="mx-auto flex w-full max-w-[760px] flex-1 flex-col gap-5 px-4 pt-4 pb-10 lg:pt-8">
      <div className="text-center">
        <h1 className={cn(LILITA, "text-[36px] leading-none lg:text-[52px]")}>
          Tables ouvertes
        </h1>
        <p className="mt-2 text-lg text-[#d9d0ff]">
          {game ? gameName(game) : gameId}
          {" · "}
          <Link
            href="/games"
            className={cn(FOCUS, "rounded underline underline-offset-4")}
          >
            Changer de jeu
          </Link>
        </p>
      </div>

      {error && (
        <p
          role="alert"
          className="rounded-2xl bg-[#fde8e6] px-4 py-3 text-center font-semibold text-[#a51d12]"
        >
          {error}
        </p>
      )}

      <div className="flex flex-col items-center gap-3">
        <button
          type="button"
          onClick={onQuickPlay}
          className={cn(
            BUTTON,
            BUTTON_YELLOW,
            "h-[64px] w-full max-w-[420px] cursor-pointer gap-2 text-[26px]",
          )}
        >
          <Zap aria-hidden strokeWidth={2.6} className="size-7" />
          Partie rapide
        </button>
        <p className="text-center text-[#d9d0ff]">
          {open > 0
            ? "On te place à la table la plus remplie. L’hôte doit t’accepter."
            : "On t’ouvre une table, et les autres peuvent te rejoindre."}
        </p>
      </div>

      <section
        aria-label="Tables"
        className="flex flex-col gap-3 rounded-[24px] bg-[#fffdf7] p-4 text-[#14102b] shadow-[0_18px_44px_#14102b80] lg:rounded-[30px] lg:p-6"
      >
        {listError ? (
          <p role="alert" className="py-8 text-center">
            La liste des tables ne répond pas. On réessaie tout seul.
          </p>
        ) : loading && tables.length === 0 ? (
          <p role="status" className="py-8 text-center">
            On cherche les tables…
          </p>
        ) : tables.length === 0 ? (
          <p className="py-8 text-center">
            Aucune table pour l’instant. Ouvre la première&nbsp;!
          </p>
        ) : (
          <ul className="flex flex-col gap-3">
            {tables.map((room) => (
              <Table
                key={room.roomId}
                room={room}
                onAsk={() => onAsk(room.roomId)}
                onTakeOver={() =>
                  // With a stake, the table itself asks before the seat.
                  room.metadata?.stake
                    ? onAsk(room.roomId)
                    : setTakeOver(room.roomId)
                }
                onWatch={() => onWatch(room.roomId)}
              />
            ))}
          </ul>
        )}

        <Link
          href={`/games/${gameId}/prepare?mode=online`}
          className={cn(
            BUTTON,
            "h-14 border-2 border-[#d8d2e6] bg-white text-[22px] hover:border-[#a79fc9] focus-visible:outline-[#5b3fd0]",
          )}
        >
          Ouvrir ma table
        </Link>
      </section>

      {takeOver && (
        <AskCard
          running
          stake={NO_STAKE}
          onAsk={() => {
            setTakeOver(null);
            onAsk(takeOver);
          }}
          onClose={() => setTakeOver(null)}
        />
      )}
    </div>
  );
}

const ACTION =
  "min-h-12 flex-1 cursor-pointer rounded-xl px-4 font-bold whitespace-nowrap outline-[#5b3fd0] focus-visible:outline-3 focus-visible:outline-offset-2 sm:flex-none";

function Table({
  room,
  onAsk,
  onTakeOver,
  onWatch,
}: {
  room: RoomListing;
  onAsk: () => void;
  onTakeOver: () => void;
  onWatch: () => void;
}) {
  const { metadata } = room;
  const seated = metadata?.players ?? 0;
  const seats = metadata?.targetPlayers ?? metadata?.maxPlayers ?? seated;
  const spectators = metadata?.spectators ?? 0;
  const free = freeSeats(room);
  const left = metadata ? seatsToTakeOver(metadata) : 0;
  const host = metadata?.hostName;
  const name = host
    ? `Table ${/^[aeiouàâéèêëîïôûœ]/i.test(host) ? "d’" : "de "}${host}`
    : `Table ${room.roomId.slice(0, 4).toUpperCase()}`;

  return (
    <li
      aria-label={name}
      className="flex flex-wrap items-center gap-x-4 gap-y-3 rounded-2xl bg-[#efeaf8] p-3 lg:p-4"
    >
      <div className="min-w-[200px] flex-1">
        <h2 className="flex flex-wrap items-baseline gap-x-2">
          <span className={cn(LILITA, "text-xl break-all")}>{name}</span>
          <span className="text-[15px] text-[#5d5679]">
            {free !== null
              ? free > 1
                ? `${free} places libres`
                : "1 place libre"
              : left > 0
                ? `Partie en cours, ${left > 1 ? `${left} places à reprendre` : "1 place à reprendre"}`
                : (PHASE_TEXT[phaseOf(room)] ?? "La table est pleine")}
          </span>
        </h2>
        <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1">
          <span
            role="img"
            aria-label={`${seated} joueurs sur ${seats}`}
            className="flex gap-1"
          >
            {Array.from({ length: seats }, (_, seat) =>
              seat < seated ? (
                <Pawn key={seat} color="#5b3fd0" className="h-6" />
              ) : (
                <span
                  key={seat}
                  className="my-0.5 size-5 rounded-full border-2 border-dashed border-[#a79fc9]"
                />
              ),
            )}
          </span>
          {metadata?.stake ? (
            <span className="text-[15px] font-semibold">
              Mise : {tokens(metadata.stake)}.{" "}
              <span className="font-normal">
                {splitText(metadata.split ?? [100])}
              </span>
            </span>
          ) : null}
          {spectators > 0 && (
            <span className="flex items-center gap-1 text-[15px]">
              <Eye aria-hidden strokeWidth={2.4} className="size-4" />
              {spectators > 1
                ? `${spectators} regardent`
                : "1 personne regarde"}
            </span>
          )}
        </div>
      </div>

      <div className="flex w-full gap-2 sm:w-auto">
        <button
          type="button"
          onClick={onWatch}
          className={cn(
            ACTION,
            "border-2 border-[#d8d2e6] bg-white hover:border-[#a79fc9]",
          )}
        >
          Regarder
        </button>
        {free !== null && (
          <button
            type="button"
            onClick={onAsk}
            className={cn(ACTION, "bg-[#ffd54a] hover:bg-[#ffe07a]")}
          >
            Demander à jouer
          </button>
        )}
        {left > 0 && (
          <button
            type="button"
            onClick={onTakeOver}
            className={cn(ACTION, "bg-[#ffd54a] hover:bg-[#ffe07a]")}
          >
            Reprendre une place
          </button>
        )}
      </div>
    </li>
  );
}
