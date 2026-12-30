"use client";

import { MoveHorizontal, Zap } from "lucide-react";

import { CardButton, FrameCard } from "@/components/game-frame/frame-card";
import { CARD_SIZE, RulesCard } from "@/components/game-frame/wooden-frame";
import { cn } from "cn";

import { TARGET_SCORE, WINNING_MARGIN } from "../engine/constants";
import { paddleImage } from "../labels";
import { useLeftHand, useMouseScreen } from "./commands";
import styles from "./rally.module.css";

const paddle = (which: "near" | "far", className?: string) => (
  // eslint-disable-next-line @next/next/no-img-element -- already at its size
  <img src={paddleImage(which)} alt="" className={className} />
);
const bolt = <Zap aria-hidden strokeWidth={1} fill="currentColor" />;

/** The paddle of the winner, above the last card. */
export const endImage = (won: boolean) =>
  paddle(won ? "near" : "far", styles.finImage);

/** The points in large, then the longest rally. */
export function EndText({
  scores,
  best,
  forfeit,
}: {
  scores: readonly [number, number];
  best: number;
  forfeit?: boolean;
}) {
  return (
    <>
      <p className={styles.finScore}>
        <b>{scores[0]}</b> à <b>{scores[1]}</b>
      </p>
      {forfeit && <p>L’autre joueur est parti.</p>}
      <p>Meilleur échange : {best}</p>
    </>
  );
}

/** « Comment jouer », with the finger or with the mouse. */
export function HowToPlay({ onClose }: { onClose: () => void }) {
  const mouse = useMouseScreen();

  return (
    <RulesCard
      title="Comment jouer"
      note={`Le premier à ${TARGET_SCORE} gagne, avec ${WINNING_MARGIN} points d’écart.`}
      onClose={onClose}
      rules={[
        {
          image: (
            <span className={styles.dessin}>
              <MoveHorizontal aria-hidden strokeWidth={2.1} />
            </span>
          ),
          title: mouse ? "Bouge la souris" : "Glisse pour bouger",
          text: mouse
            ? "Ta raquette la suit, et renvoie la balle toute seule. Au clavier : A et D, ou les flèches."
            : "Pose ton doigt sous la table. Ta raquette bouge avec lui, et renvoie la balle toute seule.",
        },
        {
          image: <span className={cn(styles.dessin, styles.dessinFort)}>{bolt}</span>,
          title: "Frappe fort",
          text: mouse
            ? "Tiens le bouton de la souris quand la balle arrive : ton coup part plus vite."
            : "Touche le bouton avant la balle : ton prochain coup part plus vite.",
        },
        {
          image: <span className={cn(styles.dessin, styles.dessinServir)}>{bolt}</span>,
          title: "Sers",
          text: mouse
            ? "Quand c’est ton tour, place-toi, puis clique ou appuie sur Espace."
            : "Quand c’est ton tour, le bouton devient jaune. Place-toi, puis touche-le.",
        },
        {
          image: <span className={styles.dessin}>{paddle("near")}</span>,
          title: "Vise",
          text: "Frappe avec le côté de la raquette pour envoyer la balle de ce côté.",
        },
      ]}
    />
  );
}

/** Online there is no pause: the side of the button is chosen here. */
export function HandCard({ onClose }: { onClose: () => void }) {
  const { label, toggle } = useLeftHand();
  return (
    <FrameCard
      key="hand"
      className={CARD_SIZE}
      title="Réglages"
      onClose={onClose}
      actions={
        <>
          <CardButton main onClick={onClose}>
            D’accord
          </CardButton>
          <CardButton tone="mauve" onClick={toggle}>
            {label}
          </CardButton>
        </>
      }
    >
      Mets le bouton rond du côté qui t’arrange.
    </FrameCard>
  );
}
