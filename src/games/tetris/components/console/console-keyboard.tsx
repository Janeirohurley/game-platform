import type { ReactNode } from "react";

import { cn } from "cn";

import type { ConsoleKey, ConsolePhase, ConsolePressed } from "./console-keys";
import styles from "./tetris-console.module.css";

/** Les dessins des boutons, repris par « Comment jouer ». */
export const KEY_ICONS = {
  left: <path d="M4 -7L-6 0L4 7Z" fill="currentColor" />,
  right: <path d="M-4 -7L6 0L-4 7Z" fill="currentColor" />,
  down: <path d="M-7 -4L0 6L7 -4Z" fill="currentColor" />,
  drop: <path d="M0 -9V4M-6 -1.5L0 4.5L6 -1.5M-7 9H7" />,
  rotate: (
    <>
      <path d="M8 2A8 8 0 1 1 4 -7" />
      <path d="M4 -11V-6.5H-1" />
    </>
  ),
};

export function KeyIcon({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <svg
      aria-hidden
      viewBox="-12 -12 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.1}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      {children}
    </svg>
  );
}

interface ConsoleKeyboardProps {
  pressed: ConsolePressed;
  onKey: (key: ConsoleKey, phase: ConsolePhase) => void;
  /** On ne joue pas : au téléphone, les boutons laissent leur place. */
  disabled: boolean;
  /** Pause, son et reset : en ordinateur, et jamais en ligne. */
  extras: boolean;
}

/**
 * Boutons de la console : le pouce gauche bouge, le pouce droit tourne. Les
 * gestes sont des « pointer events » : ils couvrent souris, doigt et stylet
 * avec un seul code, et deux doigts à la fois.
 */
export function ConsoleKeyboard({ pressed, onKey, disabled, extras }: ConsoleKeyboardProps) {
  const key = (
    id: ConsoleKey,
    place: string,
    color: string,
    label: string,
    /** Texte lu par les lecteurs d'écran (le libellé visible est plus court). */
    name: string,
  ) => (
    <div
      className={cn(styles.button, place)}
      onPointerDown={(event) => {
        if (disabled || event.button !== 0) return;
        // Garde le geste même si le doigt glisse hors du bouton.
        event.currentTarget.setPointerCapture(event.pointerId);
        onKey(id, "down");
      }}
      // Pas de focus à la souris : Espace doit rester une touche du jeu.
      onMouseDown={(event) => event.preventDefault()}
      onPointerUp={() => onKey(id, "up")}
      onPointerCancel={() => onKey(id, "up")}
      onContextMenu={(event) => event.preventDefault()}
    >
      <button
        type="button"
        aria-label={name}
        disabled={disabled}
        className={cn(styles.circle, color, pressed[id] && styles.active)}
        // Le clavier et les lecteurs d'écran : un doigt est déjà compté.
        onClick={(event) => {
          if (event.detail !== 0) return;
          onKey(id, "down");
          onKey(id, "up");
        }}
      />
      {id in KEY_ICONS && (
        <KeyIcon className={styles.arrow}>{KEY_ICONS[id as keyof typeof KEY_ICONS]}</KeyIcon>
      )}
      <span aria-hidden className={styles.label}>
        {label}
      </span>
    </div>
  );

  return (
    <div className={cn(styles.keyboard, disabled && styles.eteint)}>
      <div className={styles.mainBouger}>
        {key("left", styles.kLeft, styles.blue, "Gauche", "Déplacer à gauche")}
        {key("right", styles.kRight, styles.blue, "Droite", "Déplacer à droite")}
        {key("down", styles.kDown, styles.blue, "Bas", "Descendre la pièce")}
      </div>
      <div className={styles.mainAgir}>
        {key("drop", styles.kDrop, styles.blue, "Lâcher", "Lâcher la pièce")}
        {key("rotate", styles.kRotate, styles.blue, "Tourner", "Tourner la pièce")}
      </div>
      {extras && (
        <>
          {key("pause", cn(styles.petite, styles.kPause), styles.green, "Pause", "Mettre en pause")}
          {key("music", cn(styles.petite, styles.kMusic), styles.green, "Son", "Couper ou remettre le son")}
          {key("reset", cn(styles.petite, styles.kReset), styles.red, "Reset", "Recommencer la partie")}
        </>
      )}
    </div>
  );
}
