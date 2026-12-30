"use client";

import { useCallback, useRef, useState } from "react";

import { BackToSetup } from "@/components/back-to-setup";
import { LocalFrame } from "@/components/game-frame/local-frame";
import { RulesIcon } from "@/components/game-frame/wooden-frame";
import { useLocalLaunch } from "@/lib/games/launch";

import { endImage, EndText, HowToPlay } from "../components/cards";
import { Commands, useLeftHand, useMouseScreen } from "../components/commands";
import { RallyCourt, type Notice } from "../components/rally-court";
import { RallyBoard, RallyFrame } from "../components/rally-frame";
import type { Difficulty } from "../engine/types";
import { BALL, pointReason, RALLY_COLORS } from "../labels";
import { useControls } from "../use-controls";
import { useRallyLoop } from "./use-rally-loop";

const LEVELS: Record<Difficulty, string> = {
  chill: "Tranquille",
  club: "Club",
  pro: "Pro",
};

/** Rally, single screen against the computer. */
export function LocalRally() {
  const launch = useLocalLaunch("rally");
  const {
    match,
    effects,
    settled,
    hud,
    lastPoint,
    start,
    serve,
    togglePause,
    mustServe,
    aim,
    nudge,
    setPower,
  } = useRallyLoop((launch?.options.level as Difficulty | undefined) ?? null);

  const court = useRef<HTMLDivElement>(null);
  const cursor = useRef<HTMLSpanElement>(null);
  const [rules, setRules] = useState(false);
  const mouse = useMouseScreen();
  const { leftHanded, label, toggle } = useLeftHand();

  const paused = hud.state === "paused";
  /** The match waits while the rules are read. */
  const showRules = useCallback(
    (open: boolean) => {
      setRules(open);
      if (open !== (match.state === "paused")) togglePause();
    },
    [match, togglePause],
  );
  const onPause = useCallback(
    () => (rules ? showRules(false) : togglePause()),
    [rules, showRules, togglePause],
  );
  const controls = useControls({
    court,
    effects,
    mustServe,
    serve,
    setPower,
    aim,
    nudge,
    onPause,
  });
  const read = useCallback(
    () => ({ state: match.state, ball: match.ball, near: match.player, far: match.cpu }),
    [match],
  );

  // Never started: nobody prepared this match.
  if (hud.state === "intro") return <BackToSetup slug="rally" />;

  const over = hud.state === "over";
  const server = hud.state === "ready" ? hud.server : null;
  const falling = lastPoint !== null && (hud.state === "point" || (over && !settled));

  const notice: Notice | null = falling
    ? {
        title: lastPoint.side === 0 ? "Point pour toi !" : "Point pour l’ordinateur",
        text: pointReason(lastPoint.reason),
        point: true,
        lost: lastPoint.side === 1,
        score: `${match.scores[0]} à ${match.scores[1]}`,
      }
    : server === 0
      ? { title: "À toi de servir", text: "Place ta raquette d’abord" }
      : server === 1
        ? { title: "L’ordinateur va servir", text: "Prépare-toi" }
        : null;

  return (
    <RallyBoard
      value={{
        scores: hud.scores,
        rally: hud.state === "playing" ? hud.rally : 0,
        best: hud.best,
        leftHanded,
      }}
    >
      <LocalFrame
        frame={RallyFrame}
        slug="rally"
        paused={paused && !rules}
        onPause={(next) => {
          if (next !== paused) togglePause();
        }}
        onRestart={() => start(hud.level)}
        keepsGame
        actions={[
          { label: "Comment jouer", icon: RulesIcon, onClick: () => showRules(true) },
        ]}
        card={rules && <HowToPlay onClose={() => showRules(false)} />}
        pauseCard={{ action: mouse ? undefined : { label, onClick: toggle } }}
        end={
          over && settled
            ? {
                title: hud.winner === 0 ? "Bien joué !" : "L’ordinateur gagne",
                text: <EndText scores={hud.scores} best={hud.best} />,
                image: endImage(hud.winner === 0),
                mood: { result: hud.winner === 0 ? "won" : "lost", images: BALL },
              }
            : null
        }
        players={[
          {
            id: "you",
            name: "Toi",
            info: "Rouge",
            color: RALLY_COLORS[0],
            active: server === 0,
            near: true,
          },
          {
            id: "computer",
            name: "Ordinateur",
            info: LEVELS[hud.level],
            color: RALLY_COLORS[1],
            active: server === 1,
          },
        ]}
        bottom={
          <Commands
            controls={controls}
            cursor={cursor}
            mustServe={server === 0}
            quiet={falling}
            onServe={serve}
            canPause
          />
        }
      >
        <RallyCourt
          court={court}
          cursor={cursor}
          effects={effects}
          read={read}
          notice={notice}
        />
      </LocalFrame>
    </RallyBoard>
  );
}
