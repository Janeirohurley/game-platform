import type { ReactNode } from "react";
import { Crown } from "lucide-react";

import { Pawn } from "@/components/pawn";
import { cn } from "cn";

export interface FramePlayer {
  id: string;
  name: string;
  /** The person in front of this screen. */
  me?: boolean;
  /** One short line under the name: colour, pieces, place… */
  info?: ReactNode;
  color: string;
  /** Yellow outline: this player is the one expected to play. */
  active?: boolean;
  secondsLeft?: number | null;
  /** Lost the connection: the seat is kept. */
  away?: boolean;
  host?: boolean;
  /** Undefined when nobody can hear anybody (a local game). */
  micMuted?: boolean;
  speaking?: boolean;
  /** Camera, shown in the bubble instead of the pawn. */
  video?: ReactNode;
  /** A small view of the game of this player. */
  board?: ReactNode;
  /** Shows the game of this player in large. */
  onFollow?: () => void;
  followed?: boolean;
  /** Their portrait, for a frame that shows faces. */
  face?: ReactNode;
  /** Draughts: the colour they play, and whether they sit at the bottom. */
  side?: "white" | "black";
  near?: boolean;
  /** Ludo: their base on the board, and how far their pawns are. */
  seat?: number;
  score?: {
    rank: number;
    percent: number;
    home: number;
    /** The way made by each pawn, from 0 to 1. */
    paths: number[];
  };
  /** Ludo: the die, in the card of who plays. */
  die?: ReactNode;
  /** Ludo with local rules: the pawns they keep, and who keeps theirs. */
  jail?: PlayerJail;
  /** A computer plays this seat. */
  bot?: boolean;
  /** The whole time of a turn, when it is not the usual one. */
  secondsTotal?: number;
  /** Everything to play the turn, for a frame that puts it in their card. */
  turn?: ReactNode;
  /** What is asked of them now, written in their own label. */
  message?: { name?: string; title: string; text: string; refused?: boolean };
}

export interface PlayerJail {
  prisoners: { id: string; seat: number; name: string; mine: boolean }[];
  kept: { name: string; count: number }[];
  /** A 6 can take one out of here. */
  choice?: { number: number; play: () => void };
}

/** From this many players, smaller labels. */
const CROWDED = 4;

export function PlayerLabels({
  players,
  freeSeats = 0,
}: {
  players: FramePlayer[];
  freeSeats?: number;
}) {
  const length = players.length + (freeSeats > 0 ? 1 : 0);
  const boards = players.some(({ board }) => board);

  return (
    <ul
      aria-label="Joueurs"
      className={cn(
        "mx-auto grid w-fit max-w-full gap-1.5 md:gap-2",
        boards
          ? "flex flex-wrap justify-center"
          : length > CROWDED
            ? "w-full grid-cols-3 md:w-fit 2xl:flex"
            : length === 3
              ? "w-full grid-cols-3 md:w-fit"
              : length === 1
                ? "grid-cols-1"
                : "w-full grid-cols-2 md:w-fit lg:flex",
      )}
    >
      {players.map((player) => (
        <PlayerLabel
          key={player.id}
          player={player}
          small={length > 2}
          stacked={boards}
        />
      ))}
      {freeSeats > 0 && (
        <li className="flex min-h-11 min-w-0 items-center justify-center rounded-xl border-2 border-dashed border-white/70 bg-[#14102b]/60 px-3 text-center text-[13px] leading-tight font-semibold text-white">
          {freeSeats > 1 ? `${freeSeats} places libres` : "1 place libre"}
        </li>
      )}
    </ul>
  );
}

function PlayerLabel({
  player,
  small,
  stacked,
}: {
  player: FramePlayer;
  small: boolean;
  stacked: boolean;
}) {
  const { active, away, secondsLeft, video, board } = player;

  return (
    <li
      data-active={active || undefined}
      aria-current={active || undefined}
      className={cn(
        "pointer-events-auto flex min-w-0 items-center bg-white text-[#14102b] shadow-[0_3px_10px_#14102b66] outline-[#ffd54a]",
        small ? "gap-1.5 rounded-xl p-1 pr-2" : "gap-2 rounded-2xl p-1.5 pr-3 md:min-w-[190px]",
        stacked && "relative w-[70px] flex-wrap justify-center gap-1 p-1 pr-1 lg:w-[92px]",
        player.followed && "ring-3 ring-[#5b3fd0]",
        active && "outline-4",
        away && "bg-[#cfcad9] grayscale",
      )}
    >
      <span className="relative shrink-0">
        <span
          className={cn(
            "grid place-items-center overflow-hidden rounded-full bg-[#33207a]",
            stacked
              ? "size-6 lg:size-8"
              : small
                ? "size-9"
                : "size-12 md:size-14",
            player.speaking && "ring-3 ring-[#23a55a]",
          )}
        >
          {video ?? <Pawn color={player.color} className="h-[78%]" />}
        </span>
        {player.host && (
          <span className="absolute -top-1 -left-1 grid size-[18px] place-items-center rounded-full bg-[#ffd54a]">
            <Crown aria-hidden strokeWidth={2.6} className="size-3" />
            <span className="sr-only">Hôte</span>
          </span>
        )}
        {player.micMuted && (
          <span className="absolute -right-0.5 -bottom-0.5 size-3.5 rounded-full border-2 border-white bg-[#d92d20]">
            <span className="sr-only">Micro coupé</span>
          </span>
        )}
      </span>

      {board}

      <span
        className={cn(
          "min-w-0 flex-1 leading-tight",
          stacked && "w-full flex-none text-center",
        )}
      >
        <span
          title={player.name}
          className={cn(
            "block truncate font-bold",
            small ? "text-[13px]" : "text-base",
          )}
        >
          {player.name}
        </span>
        {(away || player.info) && (
          <span
            className={cn(
              "block truncate text-[#5d5679]",
              small ? "text-[11px]" : "text-[13px]",
            )}
          >
            {away ? "Sa place est gardée" : player.info}
          </span>
        )}
      </span>

      {active && secondsLeft != null && (
        <span
          role="timer"
          aria-label={`${secondsLeft} secondes`}
          className={cn(
            "shrink-0 rounded-lg px-1.5 font-bold tabular-nums",
            small ? "text-xs" : "text-base",
            secondsLeft <= 10 ? "bg-[#d92d20] text-white" : "bg-[#ffd54a]",
          )}
        >
          {secondsLeft}
        </span>
      )}

      {player.onFollow && (
        <button
          type="button"
          aria-label={`Suivre ${player.name}`}
          aria-pressed={player.followed}
          onClick={player.onFollow}
          className="absolute inset-0 cursor-pointer rounded-xl outline-[#ffd54a] focus-visible:outline-3"
        />
      )}
    </li>
  );
}
