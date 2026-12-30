"use client";

import { useEffect, useState, useSyncExternalStore } from "react";

import { BackToSetup } from "@/components/back-to-setup";
import { CardButton, FrameCard } from "@/components/game-frame/frame-card";
import { LocalFrame } from "@/components/game-frame/local-frame";
import { CARD_SIZE, RulesIcon } from "@/components/game-frame/wooden-frame";
import { useLocalLaunch } from "@/lib/games/launch";

import { IkibuguzoBoard } from "../components/board";
import { DeviceSettings, HowToPlay, Knob, Score } from "../components/cards";
import { FrameInfo, IkibuguzoFrame } from "../components/frame";
import { Gestures } from "../components/gestures";
import { levelOf, type Level } from "../computer";
import { readRules, type Rules, type Side } from "../engine";
import {
  countOf,
  endTexts,
  levelText,
  pebbles,
  prepMessage,
  turnMessage,
  type Names,
} from "../labels";
import { useSettings } from "../settings";
import { LocalIkibuguzo as Game } from "./local-game";

/** Reads the choices of "Prépare ta partie", then opens the board. */
export function LocalIkibuguzo() {
  const launch = useLocalLaunch("ikibuguzo");
  const [rules] = useState(() => readRules(launch?.options ?? {}));
  if (!launch) return <BackToSetup slug="ikibuguzo" />;
  return (
    <Table
      rules={rules}
      level={launch.way === "shared" ? null : levelOf(launch.options.level)}
    />
  );
}

const SOLO: Names = { names: ["Toi", "L’ordinateur"], you: 0 };
const SHARED: Names = { names: ["Joueur 1", "Joueur 2"], you: null };

function Table({ rules, level }: { rules: Rules; level: Level | null }) {
  const [game] = useState(() => new Game());
  const view = useSyncExternalStore(game.subscribe, game.view, game.view);
  const settings = useSettings();
  const [paused, setPaused] = useState(false);
  const [reading, setReading] = useState(false);

  useEffect(() => {
    game.start(rules, level);
    return () => game.stop();
  }, [game, rules, level]);
  useEffect(() => game.setPaused(paused || reading), [game, paused, reading]);

  const { phase, near, round, ends, match, seconds } = view;
  const who = level ? SOLO : SHARED;
  const starter = who.names[game.starter()];
  const over = phase === "end" ? endTexts(view, who) : null;
  const cardNames = level ? (["Toi", "Ordinateur"] as const) : SHARED.names;
  const score = rules.manches > 1 && <Score ends={ends} names={cardNames} />;

  const infoOf = (side: Side) => {
    if (phase !== "prep" && phase !== "pass") return pebbles(countOf(view, side));
    if (side === near) return "32 cailloux";
    return level || side === 0 ? "Prêt, c’est caché" : "Après toi";
  };

  return (
    <FrameInfo
      value={{
        badge:
          rules.manches > 1
            ? `Manche ${Math.min(ends.length + (phase === "end" ? 0 : 1), rules.manches)}/${rules.manches}`
            : "Une manche",
        playing: true,
      }}
    >
      <LocalFrame
        slug="ikibuguzo"
        frame={IkibuguzoFrame}
        paused={paused}
        onPause={setPaused}
        onRestart={() => game.restart()}
        // shortcut: a match is not saved, add it when players ask for it.
        keepsGame={false}
        pauseCard={{ content: <DeviceSettings />, list: true }}
        end={match && over ? { title: over.title, text: <>{over.text}{score}</>, image: <Knob /> } : null}
        players={([0, 1] as const).map((side) => {
          const active =
            phase === "prep" ? side === near : phase !== "end" && phase !== "pass" && round?.side === side;
          return {
            id: String(side),
            name: cardNames[side],
            near: side === near,
            color: side ? "#e9a18f" : "#f1ead9",
            info: infoOf(side),
            active,
            secondsLeft: seconds,
            secondsTotal: rules.temps,
            message: !active
              ? undefined
              : phase === "prep"
                ? prepMessage(view)
                : turnMessage(view, side, who, level ? levelText(level) : ""),
          };
        })}
        actions={[
          { label: "Comment jouer", icon: RulesIcon, onClick: () => setReading(true) },
        ]}
        bottom={<Gestures table={game} view={view} />}
        card={
          reading ? (
            <HowToPlay rules={rules} onClose={() => setReading(false)} />
          ) : phase === "pass" ? (
            <FrameCard
              key="pass"
              className={CARD_SIZE}
              title="Donne l’appareil à Joueur 2"
              actions={
                <CardButton main onClick={() => game.takeDevice()}>
                  C’est moi, Joueur 2
                </CardButton>
              }
            >
              Tes cailloux sont cachés.
            </FrameCard>
          ) : (
            over && (
              <FrameCard
                key="round"
                title={over.title}
                image={<Knob />}
                actions={
                  <>
                    <CardButton main onClick={() => game.nextRound()}>
                      Manche {ends.length + 1}
                    </CardButton>
                    <p className="text-[13.5px] text-[#6b6380]">
                      {starter === "Toi" ? "Cette fois, tu commences." : `Cette fois, ${starter.replace("L’", "l’")} commence.`}
                    </p>
                  </>
                }
              >
                {over.text}
                {score}
              </FrameCard>
            )
          )
        }
      >
        <IkibuguzoBoard
          table={game}
          view={view}
          names={who}
          hands={level ? [0] : phase === "prep" ? [near] : [0, 1]}
          settings={settings}
        />
      </LocalFrame>
    </FrameInfo>
  );
}
