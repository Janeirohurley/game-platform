"use client";

import { useRef, useState } from "react";
import { RotateCw } from "lucide-react";

import { BackToSetup } from "@/components/back-to-setup";
import {
  Announcement,
  TurnMessage,
} from "@/components/game-frame/game-frame";
import { LocalFrame } from "@/components/game-frame/local-frame";
import { useLocalLaunch } from "@/lib/games/launch";

import { ChessStage } from "../chess-stage";
import { END_REASONS, SIDES, takenPieces } from "../labels";
import type { ChessScene } from "../three/chess-scene";
import type { ChessMode, ChessSnapshot } from "../types";
import { PromotionDialog } from "./promotion-dialog";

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
  return <ChessTable mode={mode} />;
}

function ChessTable({ mode }: { mode: ChessMode }) {
  const scene = useRef<ChessScene | null>(null);
  const [snapshot, setSnapshot] = useState<ChessSnapshot | null>(null);
  const [promoting, setPromoting] = useState(false);
  const [paused, setPaused] = useState(false);

  const mine = mode === "hotseat" ? null : mode === "vs-bot-white" ? "w" : "b";
  const nameOf = (side: "w" | "b") =>
    mine === null ? SIDES[side].name : side === mine ? "Toi" : "Ordinateur";

  const over = snapshot?.isGameOver ?? false;
  const moves = snapshot?.history.slice(-4) ?? [];

  return (
    <LocalFrame
      slug="chess"
      paused={paused}
      onPause={setPaused}
      onRestart={() => {
        setPromoting(false);
        scene.current?.resetGame();
      }}
      // shortcut: a chess game is not saved, add it when players ask for it.
      keepsGame={false}
      end={
        snapshot?.isGameOver
          ? {
              title: !snapshot.winner
                ? "Partie nulle"
                : mine === null
                  ? `Les ${SIDES[snapshot.winner].name} gagnent !`
                  : snapshot.winner === mine
                    ? "Bien joué !"
                    : "L’ordinateur gagne",
              text: END_REASONS[snapshot.endReason ?? "draw"],
            }
          : null
      }
      players={(["w", "b"] as const).map((side) => ({
        id: side,
        name: nameOf(side),
        info: [
          mine !== null && SIDES[side].name,
          snapshot && takenPieces(side, snapshot.capturedBy[side]),
        ]
          .filter(Boolean)
          .join(" "),
        color: SIDES[side].color,
        active: !over && snapshot?.turn === side,
      }))}
      actions={[
        {
          label: "Tourner l’échiquier",
          icon: RotateCw,
          onClick: () => scene.current?.flipView(),
        },
      ]}
      announcement={
        snapshot?.inCheck && !over ? (
          <Announcement>Échec !</Announcement>
        ) : (
          moves.length > 0 && (
            <Announcement>
              Derniers coups : {moves.map(({ san }) => san).join(" ")}
            </Announcement>
          )
        )
      }
      bottom={
        snapshot && (
          <TurnMessage hint="Glisse pour tourner, molette pour zoomer, clique une pièce pour voir ses coups.">
            {snapshot.isThinking
              ? "L’ordinateur réfléchit…"
              : mine === null
                ? `Aux ${SIDES[snapshot.turn].name} de jouer`
                : snapshot.turn === mine
                  ? "À toi de jouer"
                  : "Au tour de l’ordinateur"}
          </TurnMessage>
        )
      }
      card={
        promoting &&
        snapshot && (
          <PromotionDialog
            color={snapshot.turn}
            onPick={(piece) => {
              setPromoting(false);
              scene.current?.resolvePromotion(piece);
            }}
            onCancel={() => {
              setPromoting(false);
              scene.current?.cancelPromotion();
            }}
          />
        )
      }
    >
      <ChessStage
        sceneRef={scene}
        onCreate={(created) => created.startGame(mode)}
        onSnapshot={setSnapshot}
        onPromotion={() => setPromoting(true)}
      />
    </LocalFrame>
  );
}
