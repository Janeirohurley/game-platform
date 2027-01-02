"use client";

import { useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Pause, RotateCcw, Settings2 } from "lucide-react";

import { gameName, getGameBySlug } from "@/lib/games/registry";

import { CardButton, CardLink, FrameCard } from "./frame-card";
import {
  GameFrame,
  type FrameAction,
  type FrameComponent,
  type FramePlayer,
} from "./game-frame";
import { Celebration, MoodChoices, type EndMood } from "./mood";
import { PhoneScreen } from "./phone-screen";
import { CARD_SIZE } from "./wooden-frame";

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
  pauseCard,
  frame: Frame,
  ...rest
}: {
  slug: string;
  paused: boolean;
  onPause: (paused: boolean) => void;
  onRestart: () => void;
  /** True when the game can be resumed after leaving the page. */
  keepsGame: boolean;
  /** The result, once the game is over. */
  end: { title: string; text?: ReactNode; image?: ReactNode; mood?: EndMood } | null;
  actions?: FrameAction[];
  /** A choice asked by the game itself (chess promotion). */
  card?: ReactNode;
  /** More in the pause, less at the top: only « Pause » stays there. */
  pauseCard?: {
    content?: ReactNode;
    action?: { label: string; onClick: () => void };
    /** The whole list of what can be done, under `content`. */
    list?: boolean;
  };
  /** The size of the table. */
  seats?: number;
  /** The frame of the game, when it has its own. */
  frame?: FrameComponent;
  players: FramePlayer[];
  announcement?: ReactNode;
  bottom?: ReactNode;
  children: ReactNode;
}) {
  const router = useRouter();
  const [question, setQuestion] = useState<Question | null>(null);
  const setup = `/games/${slug}/prepare`;
  const game = getGameBySlug(slug);
  const Shell = Frame ?? GameFrame;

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

  const pause = {
    label: "Pause",
    icon: Pause,
    onClick: () => onPause(true),
  };

  return (
      <Shell
        {...rest}
        title={game ? gameName(game) : slug}
        actions={
          pauseCard
            ? [...actions, pause]
            : [
                pause,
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
              ]
        }
        onQuit={() => ask("quit")}
      >
        {rest.children}
        {end ? (
          <FrameCard
            title={end.title}
            image={end.image}
            actions={
              <>
                <CardButton main onClick={onRestart}>
                  Rejouer
                </CardButton>
                <CardLink tone={Frame && "mauve"} href={setup}>Changer les réglages</CardLink>
                <CardLink tone={Frame && "link"} href="/games">Choisir un autre jeu</CardLink>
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
        ) : paused && pauseCard && !pauseCard.list ? (
          <FrameCard
            key="pause"
            className={CARD_SIZE}
            title="Pause"
            onClose={stay}
            actions={
              <>
                <CardButton main onClick={stay}>
                  Continuer
                </CardButton>
                <div className="flex gap-2.5 [&>button]:flex-1 [&>button]:px-2 [&>button]:text-[15.5px]">
                  <CardButton tone="mauve" onClick={() => ask("restart")}>
                    Recommencer
                  </CardButton>
                  {pauseCard.action && (
                    <CardButton tone="mauve" onClick={pauseCard.action.onClick}>
                      {pauseCard.action.label}
                    </CardButton>
                  )}
                </div>
                <CardButton tone="link" onClick={() => ask("settings")}>
                  Réglages
                </CardButton>
              </>
            }
          >
            {pauseCard.content}
            <MoodChoices />
          </FrameCard>
        ) : paused ? (
          <FrameCard
            key="pause"
            className={pauseCard && CARD_SIZE}
            title="Pause"
            onClose={stay}
            actions={
              <>
                <CardButton main onClick={stay}>
                  Reprendre
                </CardButton>
                <CardButton tone={pauseCard && "mauve"} onClick={() => ask("restart")}>
                  Recommencer
                </CardButton>
                <CardButton tone={pauseCard && "mauve"} onClick={() => ask("settings")}>
                  Changer les réglages
                </CardButton>
                <CardButton tone={pauseCard && "link"} onClick={() => ask("quit")}>
                  Quitter la partie
                </CardButton>
              </>
            }
          >
            {pauseCard?.content}
            <MoodChoices />
          </FrameCard>
        ) : (
          card
        )}
        <PhoneScreen landscape={game?.landscape} />
        {end?.mood && <Celebration mood={end.mood} />}
      </Shell>
  );
}
