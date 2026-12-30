"use client";

import { useEffect, useRef, type ReactNode } from "react";

import type { FrameAction } from "@/components/game-frame/game-frame";
import { isPageKey } from "@/components/game-frame/keys";
import type { EndMood } from "@/components/game-frame/mood";
import { END_IMAGE, RulesCard, RulesIcon } from "@/components/game-frame/wooden-frame";

import { RULES, StandingsCard, StandingsIcon, StandingsList } from "./components/cards";
import { TurnPanel } from "./components/turn-panel";
import { PawnImage, WoodenBoard } from "./components/wooden-board";
import { themeFor } from "./data/boardTheme";
import { LUDO_PALETTE } from "./data/track";
import { pawnImage, turnMessage, type Who } from "./labels";
import { choicesOf } from "./moves";
import { standingsOf } from "./standings";
import type { Player } from "./types/game";
import { PAWN_LIGHTS } from "./use-ludo-effects";
import type { LudoShow } from "./use-ludo-show";
import { getTrack } from "./utils/positionUtils";

/** The window opened over the game. */
export type LudoCard = "rules" | "standings" | null;

/** What the two views share: the board, the seats, the turn, the windows. */
export function useLudoView({
  players,
  current,
  dice,
  playerCount,
  phase,
  show,
  who,
  isMe,
  byName,
  watching = false,
  forced = null,
  canAct,
  paused = false,
  card,
  onCard,
  places,
  secondsLeft,
  secondsTotal,
  onRoll,
  onMove,
  onDigit,
  onBusyKey,
}: {
  players: readonly Player[];
  current: Player | undefined;
  dice: number | null;
  playerCount: number;
  phase: "setup" | "playing" | "finished";
  show: LudoShow;
  who: (player: Player) => Who;
  /** The reader, highlighted in the standings. */
  isMe: (player: Player) => boolean;
  /** A captured pawn is told by the name of its player; else by its colour. */
  byName: boolean;
  watching?: boolean;
  /** Whose only move is played by the server. */
  forced?: string | null;
  /** The reader holds the turn, and nothing stops them. */
  canAct: boolean;
  paused?: boolean;
  card: LudoCard;
  onCard: (card: LudoCard) => void;
  places?: Record<string, number>;
  secondsLeft: number | null;
  secondsTotal?: number;
  onRoll: () => void;
  onMove: (pieceIndex: number) => void;
  /** A digit while no roll waits (local game). */
  onDigit?: (value: number) => void;
  /** A key while the die rolls. */
  onBusyKey?: () => void;
}) {
  const { walk, roll, last, busy } = show;

  // The turn may have passed already: who is being shown keeps the word.
  const heldBy = roll?.player ?? walk?.player;
  const speaker = (heldBy && players.find(({ id }) => id === heldBy)) || current;
  const mine = speaker !== undefined && who(speaker) !== "theirs";

  const choices =
    phase === "playing" && canAct && !busy && dice !== null && current
      ? choicesOf(players, current, dice, playerCount).filter(
          ({ move }) => current.pieces[move.pieceIndex].canMove,
        )
      : [];
  const canRoll = phase === "playing" && canAct && !busy && dice === null;

  const seen = players.map((player) => ({
    ...player,
    pieces: player.pieces.map((piece) => ({
      ...piece,
      position: show.seen[piece.id] ?? piece.position,
    })),
  }));
  // Over: the window of the end keeps its first list, taken while the last pawn walks.
  const standings = standingsOf(phase === "finished" ? players : seen, playerCount, places);
  const { finishedPosition, shape } = getTrack(playerCount);
  const colors = themeFor(shape).players;

  const number = roll ? roll.value : walk ? show.face : dice;
  const message =
    phase === "finished"
      ? { title: "Partie finie", text: "Bravo à tous" }
      : speaker &&
        turnMessage({
          who: who(speaker),
          name: speaker.name,
          color: speaker.color,
          watching,
          rolling: roll?.rolling ?? false,
          dice: number,
          choices: choices.length,
          nothing: roll?.nothing ?? false,
          forced: walk !== null && forced === walk.player,
          moving: walk !== null,
          // Its first cell, before the step and after it.
          leaving: walk !== null && (walk.path[0] ?? show.seen[walk.piece]) === 0,
          news:
            last && last.player === speaker.id
              ? {
                  finished: last.finished,
                  six: last.six,
                  victims: players
                    .filter(({ pieces }) => pieces.some(({ id }) => last.taken.includes(id)))
                    .map((player) => ({
                      mine: byName && isMe(player),
                      name: byName ? player.name : undefined,
                      color: player.color,
                    })),
                }
              : null,
        });

  const seat = (player: Player) => {
    const row = standings.find((standing) => standing.player.id === player.id);
    const speaks = phase !== "setup" && player.id === speaker?.id;
    return {
      seat: LUDO_PALETTE.indexOf(player.color),
      color: colors[player.color],
      near: isMe(player),
      active: phase === "playing" && speaks,
      secondsLeft: speaker === current ? secondsLeft : null,
      secondsTotal,
      score:
        phase === "setup" || !row
          ? undefined
          : {
              rank: row.rank,
              percent: row.percent,
              home: row.player.pieces.filter(({ position }) => position === finishedPosition)
                .length,
            },
      message: speaks ? message : undefined,
      turn: speaks && message && (
        <TurnPanel
          face={roll || walk ? show.face : (dice ?? show.face)}
          rolling={roll?.rolling ?? false}
          message={message}
          roll={
            phase === "playing" && mine && canAct && (number === null || roll?.rolling)
              ? canRoll
                ? onRoll
                : null
              : undefined
          }
          choices={choices}
          color={player.color}
          playerCount={playerCount}
          onChoose={onMove}
        />
      ),
    };
  };

  // The same seat as in the frame, which reads it on the cards.
  const own = players.find(isMe);

  const keys = useRef<(event: KeyboardEvent) => void>(null);
  useEffect(() => {
    keys.current = (event) => {
      if (phase !== "playing" || paused || card || isPageKey(event)) return;
      if (event.ctrlKey || event.metaKey || event.altKey || event.repeat) return;
      if (document.querySelector("dialog[open]")) return;
      const enter = event.key === "Enter";
      const digit = /^[1-6]$/.test(event.key) ? Number(event.key) : 0;
      if (!enter && !digit) return;
      if (roll?.rolling) return onBusyKey?.();
      if (enter && canRoll) {
        event.preventDefault();
        onRoll();
      } else if (digit && choices.length > 0) {
        const choice = choices.find(({ number }) => number === digit);
        if (choice) onMove(choice.move.pieceIndex);
      } else if (digit && canRoll) {
        onDigit?.(digit);
      }
    };
  });
  useEffect(() => {
    const listen = (event: KeyboardEvent) => keys.current?.(event);
    window.addEventListener("keydown", listen);
    return () => window.removeEventListener("keydown", listen);
  }, []);

  const list = <StandingsList rows={standings} isMe={isMe} />;
  const close = () => onCard(null);

  return {
    seat,
    card:
      card === "rules" ? (
        <RulesCard
          rules={RULES}
          note="Le premier qui rentre ses 4 pions gagne."
          onClose={close}
        />
      ) : card === "standings" ? (
        <StandingsCard onClose={close}>
          {list}
        </StandingsCard>
      ) : null,
    standings: list,
    winnerImage: (player: Player): ReactNode => (
      <PawnImage color={player.color} className={END_IMAGE} />
    ),
    actions: [
      { label: "Classement", icon: StandingsIcon, onClick: () => onCard("standings") },
      { label: "Les règles", icon: RulesIcon, onClick: () => onCard("rules") },
    ] satisfies FrameAction[],
    endMood: (result: EndMood["result"]): EndMood => ({
      result,
      images: LUDO_PALETTE.map(pawnImage),
      colors: Object.values(PAWN_LIGHTS),
    }),
    board: (
      <WoodenBoard
        players={phase === "setup" ? [] : players}
        playerCount={playerCount}
        ownSeat={own && LUDO_PALETTE.indexOf(own.color)}
        show={show}
        current={current}
        choices={choices}
        isMe={isMe}
        onChoose={onMove}
      />
    ),
  };
}
