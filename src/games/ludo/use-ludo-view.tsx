"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

import type { FrameAction } from "@/components/game-frame/game-frame";
import type { PlayerJail } from "@/components/game-frame/player-label";
import { isPageKey } from "@/components/game-frame/keys";
import type { EndMood } from "@/components/game-frame/mood";
import { END_IMAGE, RulesCard, RulesIcon } from "@/components/game-frame/wooden-frame";

import { tableTitle } from "@/lib/games/registry";

import { RULES, StandingsCard, StandingsIcon, StandingsList } from "./components/cards";
import { QUICK } from "./components/dice-hold";
import { Dice, TurnPanel, type ThrowActions } from "./components/turn-panel";
import { PawnImage, WoodenBoard } from "./components/wooden-board";
import { themeFor } from "./data/boardTheme";
import { LUDO_PALETTE, type LudoColor, type LudoVariant } from "./data/track";
import { pawnImage, turnMessage, type Who } from "./labels";
import { choicesOf } from "./moves";
import { JAILED } from "./pieces";
import { standingsOf } from "./standings";
import { progressForPositions } from "./utils/progress";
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
  variant = "classic",
  phase,
  show,
  who,
  isMe,
  byName,
  watching = false,
  hints = true,
  forced = null,
  canAct,
  paused = false,
  card,
  onCard,
  places,
  secondsLeft,
  secondsTotal,
  onRoll,
  onHold,
  onMove,
  onDigit,
  onBusyKey,
}: {
  players: readonly Player[];
  current: Player | undefined;
  dice: number | null;
  playerCount: number;
  variant?: LudoVariant;
  phase: "setup" | "playing" | "finished";
  show: LudoShow;
  who: (player: Player) => Who;
  /** The reader, highlighted in the standings. */
  isMe: (player: Player) => boolean;
  /** A captured pawn is told by the name of its player; else by its colour. */
  byName: boolean;
  watching?: boolean;
  /** The screen shows where a pawn lands and whom it takes. */
  hints?: boolean;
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
  onRoll: (power: number) => void;
  /** The button is held: the strength so far; null when nothing is thrown after all. */
  onHold: (power: (() => number) | null) => void;
  onMove: (pieceIndex: number) => void;
  /** A digit while no roll waits (local game). */
  onDigit?: (value: number) => void;
  /** A key while the die rolls. */
  onBusyKey?: () => void;
}) {
  const { walk, roll, last, busy } = show;

  // The turn may have passed already: who is being shown keeps the word. Then the die
  // goes from the board to the card of who plays next.
  const heldBy = roll?.player ?? walk?.player;
  const speaker = (heldBy && players.find(({ id }) => id === heldBy)) || current;
  const mine = speaker !== undefined && who(speaker) !== "theirs";

  const choices =
    phase === "playing" && canAct && !busy && dice !== null && current
      ? choicesOf(players, current, dice, playerCount, variant, hints).filter(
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
  const { finishedPosition, shape, rules } = getTrack(playerCount, variant);
  const colors = themeFor(shape).players;

  const number = roll ? roll.value : walk ? show.face : dice;
  const throwActions: ThrowActions = {
    onHold,
    onThrow: onRoll,
    onCancel: () => onHold(null),
  };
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
          invalid: roll !== null && !roll.rolling && roll.value === null,
          passes: roll?.passes,
          forced: walk !== null && forced === walk.player,
          moving: walk !== null,
          // Its first cell, before the step and after it.
          leaving: walk !== null && (walk.path[0] ?? show.seen[walk.piece]) === 0,
          freed: walk?.from === JAILED,
          news:
            last && last.player === speaker.id
              ? {
                  finished: last.finished,
                  six: last.six,
                  freed: last.from === JAILED,
                  jail: rules.jail,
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

  // In the order they came: the last one taken is the last in its cell. The state forgets
  // at once who kept a pawn, but it is still seen there until it leaves.
  const [arrivals, setArrivals] = useState<{ id: string; by: LudoColor }[]>([]);
  const jailed = players.flatMap((owner) =>
    owner.pieces.flatMap(({ id, jailedBy }) => {
      const by = jailedBy ?? arrivals.find((old) => old.id === id)?.by;
      return by && show.seen[id] === JAILED ? [{ id, owner, by }] : [];
    }),
  );
  const order = (id: string) => arrivals.findIndex((old) => old.id === id);
  if (
    jailed.length !== arrivals.length ||
    jailed.some(({ id, by }) => arrivals[order(id)]?.by !== by)
  ) {
    const rank = (id: string) => (order(id) < 0 ? arrivals.length : order(id));
    setArrivals(jailed.map(({ id, by }) => ({ id, by })).sort((x, y) => rank(x.id) - rank(y.id)));
  }

  const jailOf = (player: Player): PlayerJail => {
    const pawns = jailed
      .filter(({ by }) => by === player.color)
      .sort((a, b) => order(a.id) - order(b.id));
    // One head of each colour first: nobody is hidden behind a crowd.
    const first = pawns.filter(({ owner }, index) => pawns.findIndex((pawn) => pawn.owner === owner) === index);
    const choice = choices.find(({ jailer }) => jailer?.id === player.id);
    return {
      prisoners: [...first, ...pawns.filter((pawn) => !first.includes(pawn))].map(({ id, owner }) => ({
        id,
        seat: LUDO_PALETTE.indexOf(owner.color),
        name: owner.name,
        mine: isMe(owner),
      })),
      kept: players.flatMap((jailer) => {
        const count = jailed.filter(({ owner, by }) => owner === player && by === jailer.color).length;
        return count > 0 ? [{ name: isMe(jailer) ? "toi" : jailer.name, count }] : [];
      }),
      choice: choice && { number: choice.number, play: () => onMove(choice.move.pieceIndex) },
    };
  };

  // The same seat as in the frame, which reads it on the cards.
  const own = players.find(isMe);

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
              paths: row.player.pieces
                .map(({ position }) => progressForPositions([Math.max(-1, position)], playerCount) / 100)
                .sort((a, b) => b - a),
              home: row.player.pieces.filter(({ position }) => position === finishedPosition)
                .length,
            },
      message: speaks ? message : undefined,
      die: speaks && (
        <Dice face={roll || walk ? show.face : (dice ?? show.face)} rolling={roll?.rolling ?? false} />
      ),
      jail: rules.jail && phase !== "setup" ? jailOf(player) : undefined,
      turn: speaks && message && (
        <TurnPanel
          message={message}
          seconds={phase === "playing" && speaker === current ? secondsLeft : null}
          roll={
            phase === "playing" && mine && canAct && (number === null || roll?.rolling)
              ? canRoll
                ? throwActions
                : null
              : undefined
          }
          choices={choices}
          kept={own && rules.jail ? jailOf(own).kept : []}
          color={player.color}
          ownColor={own?.color}
          playerCount={playerCount}
          onChoose={onMove}
        />
      ),
    };
  };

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
        onRoll(QUICK);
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
          title={variant === "classic" ? undefined : tableTitle("ludo", variant)}
          rules={RULES[variant]}
          note={`Le premier qui rentre ses 4 pions gagne.${hints ? "" : " À cette table, l’écran ne dit pas où un pion arrive ni s’il en prend un autre : à toi de compter."}`}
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
      { label: "Classement", icon: StandingsIcon, spare: true, onClick: () => onCard("standings") },
      { label: "Les règles", icon: RulesIcon, spare: true, onClick: () => onCard("rules") },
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
        variant={variant}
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
