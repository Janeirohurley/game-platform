"use client";

import { useEffect, useState } from "react";

import { ArrowRight, ChevronsRight, Dices, DoorOpen, Flag, Shield, Swords, type LucideIcon } from "lucide-react";

import { giveKeysBack, type FramePlayer } from "@/components/game-frame/game-frame";
import { playSound } from "@/lib/sounds";
import { cn } from "cn";

import type { LudoColor } from "../data/track";
import { describe, type Choice } from "../moves";
import styles from "./ludo.module.css";
import { PawnImage } from "./wooden-board";

/** The label of a choice, drawn: on a small phone there is no room for the word. */
const DRAWINGS: Record<Choice["label"], LucideIcon> = {
  Arriver: Flag,
  Prendre: Swords,
  Sortir: DoorOpen,
  Couloir: ChevronsRight,
  "À l’abri": Shield,
  Avancer: ArrowRight,
};

const FACES = [1, 2, 3, 4, 5, 6];

/** The faces that go by while it rolls say nothing about the result. */
function Dice({ face, rolling }: { face: number; rolling: boolean }) {
  const [passing, setPassing] = useState(1);
  useEffect(() => {
    if (!rolling) return;
    const timer = window.setInterval(
      () => setPassing((old) => ((old + 4) % 6) + 1),
      75,
    );
    return () => window.clearInterval(timer);
  }, [rolling]);

  return (
    <span
      role="img"
      data-de
      aria-label={rolling ? "Le dé roule" : `Dé : ${face}`}
      className={cn(styles.de, rolling && styles.roule)}
    >
      {/* All six are there: none has to load in the middle of a roll. */}
      {FACES.map((value) => (
        // eslint-disable-next-line @next/next/no-img-element -- already at its size
        <img
          key={value}
          src={`/ludo/de-${value}.webp`}
          alt=""
          draggable={false}
          hidden={value !== (rolling ? passing : face)}
        />
      ))}
    </span>
  );
}

/**
 * The die, what happens, and what can be done. `LudoFrame` puts it in the card
 * of who plays, or under the board on a phone.
 */
export function TurnPanel({
  face,
  rolling,
  message,
  roll,
  choices,
  color,
  playerCount,
  onChoose,
}: {
  face: number;
  rolling: boolean;
  message: NonNullable<FramePlayer["message"]>;
  /** The button is there; `null` while the die cannot be thrown yet. */
  roll?: (() => void) | null;
  choices: readonly Choice[];
  color: LudoColor;
  playerCount: number;
  onChoose: (pieceIndex: number) => void;
}) {
  return (
    <>
      <Dice face={face} rolling={rolling} />
      {/* Read out by the one status line of the frame. */}
      <div aria-hidden className={styles.mot}>
        <strong>
          {message.name && <span title={message.name}>{message.name}</span>}
          <span>{message.title}</span>
        </strong>
        <small>{message.text}</small>
      </div>
      {roll !== undefined && (
        <button
          type="button"
          disabled={!roll}
          onClick={(event) => {
            giveKeysBack(event);
            playSound("buttonClick");
            roll?.();
          }}
          className={styles.lancer}
        >
          <Dices aria-hidden strokeWidth={2.2} />
          <span>Lancer le dé</span>
        </button>
      )}
      {choices.length > 0 && (
        <div
          role="group"
          aria-label={choices.length > 1 ? "Choisis un pion" : "Joue ce pion"}
          className={styles.choix}
        >
          {choices.map((choice) => {
            const Drawing = DRAWINGS[choice.label];
            return (
            <button
              key={choice.number}
              type="button"
              aria-label={`${choice.number} ${describe(choice, playerCount)}`}
              onClick={(event) => {
                giveKeysBack(event);
                playSound("buttonClick");
                onChoose(choice.move.pieceIndex);
              }}
              className={cn(choice.victims.length > 0 && styles.rose)}
            >
              <PawnImage color={color} />
              <b>{choice.number}</b>
              <Drawing aria-hidden strokeWidth={2.6} />
              <span>
                {choice.label}
                {choice.victims.length > 0 && (
                  <em> {choice.victims.map(({ name }) => name).join(" et ")}</em>
                )}
              </span>
            </button>
            );
          })}
        </div>
      )}
    </>
  );
}
