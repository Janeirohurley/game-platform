"use client";

import { useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Pause, RotateCcw, Settings2 } from "lucide-react";

import { gameName, getGameBySlug } from "@/lib/games/registry";

import { CardButton, CardLink, FrameCard } from "./frame-card";
import { GameFrame, type FrameAction, type FramePlayer } from "./game-frame";

type Question = "restart" | "settings" | "quit";

const QUESTIONS: Record<Question, { title: string; yes: string }> = {
  restart: { title: "Recommencer la partie ?", yes: "Recommencer" },
  settings: { title: "Changer les réglages ?", yes: "Changer les réglages" },
  quit: { title: "Quitter la partie ?", yes: "Quitter la partie" },
};

/** The frame of a game played on this device: pause, end, leaving. */
export function LocalFrame({
  slug,
  paused,
  onPause,
  onRestart,
  keepsGame,
  end,
  actions = [],
  card,
  ...frame
}: {
  slug: string;
  paused: boolean;
  onPause: (paused: boolean) => void;
  onRestart: () => void;
  /** True when the game can be resumed after leaving the page. */
  keepsGame: boolean;
  /** The result, once the game is over. */
  end: { title: string; text?: ReactNode } | null;
  actions?: FrameAction[];
  /** A choice asked by the game itself (chess promotion). */
  card?: ReactNode;
  players: FramePlayer[];
  announcement?: ReactNode;
  bottom?: ReactNode;
  children: ReactNode;
}) {
  const router = useRouter();
  const [question, setQuestion] = useState<Question | null>(null);
  const setup = `/games/${slug}/prepare`;
  const game = getGameBySlug(slug);

  const ask = (next: Question) => {
    // Nothing is lost once the game is over.
    if (end) return answer(next);
    onPause(true);
    setQuestion(next);
  };

  const answer = (to: Question) => {
    setQuestion(null);
    if (to === "restart") {
      onPause(false);
      onRestart();
    } else {
      router.push(setup);
    }
  };

  const stay = () => {
    setQuestion(null);
    onPause(false);
  };

  return (
      <GameFrame
        {...frame}
        title={game ? gameName(game) : slug}
        actions={[
          {
            label: "Pause",
            icon: Pause,
            onClick: () => onPause(true),
          },
          {
            label: "Recommencer",
            icon: RotateCcw,
            onClick: () => ask("restart"),
          },
          ...actions,
          {
            label: "Changer les réglages",
            icon: Settings2,
            onClick: () => ask("settings"),
          },
        ]}
        onQuit={() => ask("quit")}
      >
        {frame.children}
        {end ? (
          <FrameCard
            title={end.title}
            actions={
              <>
                <CardButton main onClick={onRestart}>
                  Rejouer
                </CardButton>
                <CardLink href={setup}>Changer les réglages</CardLink>
                <CardLink href="/games">Choisir un autre jeu</CardLink>
              </>
            }
          >
            {end.text}
          </FrameCard>
        ) : question ? (
          <FrameCard
            key={question}
            title={QUESTIONS[question].title}
            onClose={stay}
            actions={
              <>
                <CardButton main onClick={stay}>
                  Continuer à jouer
                </CardButton>
                <CardButton onClick={() => answer(question)}>
                  {QUESTIONS[question].yes}
                </CardButton>
              </>
            }
          >
            {question !== "restart" && keepsGame
              ? "Ta partie est gardée : tu pourras la reprendre."
              : "La partie en cours sera perdue."}
          </FrameCard>
        ) : paused ? (
          <FrameCard
            title="Pause"
            onClose={stay}
            actions={
              <>
                <CardButton main onClick={stay}>
                  Reprendre
                </CardButton>
                <CardButton onClick={() => ask("restart")}>
                  Recommencer
                </CardButton>
                <CardButton onClick={() => ask("settings")}>
                  Changer les réglages
                </CardButton>
                <CardButton onClick={() => ask("quit")}>
                  Quitter la partie
                </CardButton>
              </>
            }
          />
        ) : (
          card
        )}
      </GameFrame>
  );
}
