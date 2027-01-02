"use client";

import { useEffect, useRef } from "react";

import { giveKeysBack, type FramePlayer } from "@/components/game-frame/game-frame";
import { playSound } from "@/lib/sounds";

import type { LudoColor } from "../data/track";
import { describe, type Choice } from "../moves";
import { holdToThrow } from "./dice-hold";
import styles from "./ludo.module.css";
import { PawnImage } from "./wooden-board";

const FACES = [1, 2, 3, 4, 5, 6];

/** The die in its card. While it rolls, `DiceView` draws it over the board. */
export function Dice({ face, rolling }: { face: number; rolling: boolean }) {
  return (
    <span
      role="img"
      data-de
      aria-label={rolling ? "Le dé roule" : `Dé : ${face}`}
      className={styles.de}
    >
      {/* All six are there: none has to load in the middle of a roll. */}
      {FACES.map((value) => (
        // eslint-disable-next-line @next/next/no-img-element -- already at its size
        <img
          key={value}
          src={`/ludo/de-${value}.webp`}
          alt=""
          draggable={false}
          hidden={value !== face}
        />
      ))}
    </span>
  );
}

/** What the button of the throw does. It gives a strength, never a number. */
export interface ThrowActions {
  onHold: (power: () => number) => void;
  onThrow: (power: number) => void;
  onCancel: () => void;
}

/** A short press throws at once; held, it fills up and the die leaves when it is released. */
function ThrowButton({ roll }: { roll: ThrowActions | null }) {
  const button = useRef<HTMLButtonElement>(null);
  const latest = useRef(roll);
  useEffect(() => {
    latest.current = roll;
  });

  const ready = roll !== null;
  useEffect(() => {
    if (!ready || !button.current) return;
    /** The strength it left with: it is shaken as hard until the throw comes. */
    let left: number | null = null;
    return holdToThrow(button.current, {
      ready: () => true,
      onHold: (power) => {
        left = null;
        playSound("buttonClick");
        latest.current?.onHold(() => left ?? power());
      },
      onThrow: (power) => {
        left = power;
        latest.current?.onThrow(power);
      },
      // Also when the turn is lost while it is held.
      onCancel: () => latest.current?.onCancel(),
    });
  }, [ready]);

  return (
    <button ref={button} type="button" disabled={!ready} className={styles.lancer}>
      <i aria-hidden />
      <span>Lancer le dé</span>
    </button>
  );
}

/**
 * What happens and what can be done: always in the same place, whoever plays. The die and
 * the time left are on the card of who plays.
 */
export function TurnPanel({
  message,
  seconds,
  roll,
  choices,
  kept,
  color,
  ownColor,
  playerCount,
  onChoose,
}: {
  message: NonNullable<FramePlayer["message"]>;
  /** The time left, for who cannot see the ring. */
  seconds: number | null;
  /** The button is there; `null` while the die cannot be thrown yet. */
  roll?: ThrowActions | null;
  choices: readonly Choice[];
  /** Where the pawns of the reader are locked up. */
  kept: { name: string; count: number }[];
  color: LudoColor;
  ownColor?: LudoColor;
  playerCount: number;
  onChoose: (pieceIndex: number) => void;
}) {
  return (
    <>
      {/* Read out by the one status line of the frame. */}
      <div aria-hidden className={styles.mot}>
        <strong title={message.name}>
          {message.name} {message.title}
        </strong>
        <small>{message.text}</small>
      </div>
      {seconds !== null && (
        <span role="timer" className="sr-only">
          {seconds} secondes
        </span>
      )}
      {roll !== undefined ? (
        <ThrowButton roll={roll} />
      ) : choices.length > 0 ? (
        <div
          role="group"
          aria-label={choices.length > 1 ? "Choisis un pion" : "Joue ce pion"}
          className={styles.choix}
        >
          {choices.map((choice) => {
            const who = choice.jailer
              ? `chez ${choice.jailer.name}`
              : choice.victims.map(({ name }) => name).join(" et ");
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
              >
                <span className={styles.tetiere}>
                  <b>{choice.number}</b>
                  {choice.jailer ? (
                    <span
                      style={{ borderColor: `var(--camp-${choice.jailer.color})` }}
                      className={styles.chez}
                    >
                      <PawnImage color={choice.jailer.color} />
                    </span>
                  ) : (
                    <PawnImage color={color} />
                  )}
                </span>
                <span className={styles.quoi}>
                  <strong>{choice.label}</strong>
                  {who && <small>{who}</small>}
                </span>
              </button>
            );
          })}
        </div>
      ) : (
        kept.length > 0 &&
        ownColor && (
          <div className={styles.miens}>
            <span>
              {kept.reduce((sum, { count }) => sum + count, 0) > 1
                ? "Tes pions enfermés"
                : "Ton pion enfermé"}
            </span>
            <ul>
              {kept.map(({ name, count }) => (
                <li key={name}>
                  <PawnImage color={ownColor} />
                  {count > 1 && <b>{count}</b>}
                  <span>chez {name}</span>
                </li>
              ))}
            </ul>
          </div>
        )
      )}
    </>
  );
}
