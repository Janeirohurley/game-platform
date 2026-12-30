"use client";

import { useEffect, useState } from "react";

import { BackToSetup } from "@/components/back-to-setup";
import { Announcement } from "@/components/game-frame/game-frame";
import { LocalFrame } from "@/components/game-frame/local-frame";
import { RulesIcon } from "@/components/game-frame/wooden-frame";
import { useLocalLaunch } from "@/lib/games/launch";

import { ChessFrame } from "../components/chess-frame";
import {
  endMood,
  FlipIcon,
  HowToPlay,
  PromotionCard,
  Taken,
  winnerImage,
} from "../components/cards";
import { ChessStage } from "../chess-stage";
import { END_REASONS, otherSide, SIDES, turnMessage } from "../labels";
import { levelOf, LEVELS, type ChessLevel } from "../levels";
import type { ChessColor, ChessMode } from "../types";
import { useChessMatch } from "../use-chess-match";
import { In3D, useChessView } from "../view-choice";

/** Reads the choices of "Prépare ta partie", then opens the board. */
export function LocalChess() {
  const launch = useLocalLaunch("chess");
  if (!launch) return <BackToSetup slug="chess" />;

  const mode: ChessMode =
    launch.way === "shared"
      ? "hotseat"
      : launch.options.color === 1
        ? "vs-bot-black"
        : "vs-bot-white";
  return <ChessTable mode={mode} level={levelOf(launch.options.level)} />;
}

function ChessTable({ mode, level }: { mode: ChessMode; level: ChessLevel }) {
  const { match, view } = useChessMatch();
  const { in3D, failed, onFail, choice, actions } = useChessView();
  const [rules, setRules] = useState(false);
  const [paused, setPaused] = useState(false);

  useEffect(() => match.startGame(mode, level), [match, mode, level]);

  const { snapshot, side: near } = view;
  const mine = mode === "hotseat" ? null : mode === "vs-bot-white" ? "w" : "b";
  const nameOf = (side: ChessColor) =>
    mine === null ? SIDES[side].name : side === mine ? "Toi" : "Ordinateur";
  const levelText = `niveau ${LEVELS[level].name}`;

  return (
    <In3D value={in3D}>
      <LocalFrame
        slug="chess"
        frame={ChessFrame}
        paused={paused}
        onPause={setPaused}
        onRestart={() => match.resetGame()}
        // shortcut: a chess game is not saved, add it when players ask for it.
        keepsGame={false}
        pauseCard={{ content: choice, list: true }}
        end={
          view.ended
            ? {
                title: !snapshot.winner
                  ? "Partie nulle"
                  : mine === null
                    ? `Les ${SIDES[snapshot.winner].name.toLowerCase()} gagnent !`
                    : snapshot.winner === mine
                      ? "Bien joué !"
                      : "L’ordinateur gagne",
                text: END_REASONS[snapshot.endReason ?? "draw"],
                image: winnerImage(snapshot.winner),
                mood: endMood(snapshot.winner, mine),
              }
            : null
        }
        players={(["w", "b"] as const).map((side) => ({
          id: side,
          name: nameOf(side),
          side: side === "w" ? "white" : "black",
          near: side === near,
          info:
            mine === null
              ? undefined
              : side === mine
                ? SIDES[side].name
                : `${SIDES[side].name}, ${levelText}`,
          color: SIDES[side].color,
          active: !snapshot.isGameOver && snapshot.turn === side,
          board: <Taken side={side} snapshot={snapshot} />,
          message:
            snapshot.turn === side
              ? turnMessage(view, {
                  who: mine === null ? "shared" : side === mine ? "mine" : "theirs",
                  name: "L’ordinateur",
                  rival: nameOf(otherSide(side)),
                  waitText: levelText[0].toUpperCase() + levelText.slice(1),
                })
              : undefined,
        }))}
        actions={[
          ...actions,
          {
            label: "Tourner l’échiquier",
            icon: FlipIcon,
            onClick: () => match.flipView(),
          },
          {
            label: "Comment jouer",
            icon: RulesIcon,
            onClick: () => setRules(true),
          },
        ]}
        announcement={
          failed ? (
            <Announcement>La 3D ne marche pas ici : voici la vue d’en haut.</Announcement>
          ) : (
            view.engineDown && (
              <Announcement>L’ordinateur joue au hasard : son moteur ne répond pas.</Announcement>
            )
          )
        }
        card={
          view.promoting ? (
            <PromotionCard
              color={snapshot.turn}
              onPick={(piece) => match.resolvePromotion(piece)}
              onCancel={() => match.cancelPromotion()}
            />
          ) : (
            rules && <HowToPlay in3D={in3D} onClose={() => setRules(false)} />
          )
        }
      >
        <ChessStage
          view={view}
          watching={false}
          in3D={in3D}
          onFail={onFail}
          onTouch={(square) => match.touch(square)}
        />
      </LocalFrame>
    </In3D>
  );
}
