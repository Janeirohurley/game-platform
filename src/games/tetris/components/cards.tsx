"use client";

import { CardButton, CardLink, FrameCard } from "@/components/game-frame/frame-card";
import { useDesk } from "@/components/game-frame/use-desk";
import { CARD_SIZE, RulesCard } from "@/components/game-frame/wooden-frame";
import { whole } from "@/lib/games/paid";
import { cn } from "cn";

import { LINES_PER_LEVEL } from "../engine";
import { KEY_ICONS, KeyIcon } from "./console/console-keyboard";
import { useLeftHand } from "./screen";
import styles from "./tetris.module.css";

const key = (name: keyof typeof KEY_ICONS) => (
  <span className={styles.dessin}>
    <KeyIcon>{KEY_ICONS[name]}</KeyIcon>
  </span>
);

export function HowToPlay({ online, onClose }: { online?: boolean; onClose: () => void }) {
  const desk = useDesk();
  return (
    <RulesCard
      title="Comment jouer"
      note={
        online
          ? `Le dernier encore en jeu gagne.${desk ? " Au clavier : les flèches, et Espace pour lâcher." : ""}`
          : `Toutes les ${LINES_PER_LEVEL} lignes, ça va plus vite. La partie finit quand les pièces touchent le haut.`
      }
      onClose={onClose}
      rules={[
        {
          image: (
            <span className={cn(styles.dessin, styles.dessinLigne)}>
              <KeyIcon>
                <path d="M-10 -3h6v6h-6zM-3 -3h6v6h-6zM4 -3h6v6h-6z" fill="currentColor" />
              </KeyIcon>
            </span>
          ),
          title: "Le but",
          text: "Remplis une ligne entière : elle disparaît et tu marques des points.",
        },
        {
          image: key("left"),
          title: "Bouge",
          text: "À gauche, à droite, ou plus vite vers le bas. Garde le bouton appuyé pour continuer.",
        },
        {
          image: key("rotate"),
          title: "Tourne",
          text: "Un quart de tour à chaque appui.",
        },
        {
          image: key("drop"),
          title: "Lâche",
          text: "La pièce tombe d’un coup, là où tu vois son ombre.",
        },
      ]}
    />
  );
}

export function PauseCard({
  soundOn,
  onSound,
  onResume,
  onRestart,
}: {
  soundOn: boolean;
  onSound: () => void;
  onResume: () => void;
  onRestart: () => void;
}) {
  const desk = useDesk();
  const { label, toggle } = useLeftHand();

  return (
    <FrameCard
      key="pause"
      className={CARD_SIZE}
      title="Pause"
      onClose={onResume}
      actions={
        <>
          <CardButton main onClick={onResume}>
            Reprendre
          </CardButton>
          <div className="flex gap-2.5 [&>button]:flex-1 [&>button]:px-2 [&>button]:text-[15.5px]">
            <CardButton tone="mauve" onClick={onRestart}>
              Recommencer
            </CardButton>
            <CardButton tone="mauve" onClick={onSound}>
              {soundOn ? "Couper le son" : "Remettre le son"}
            </CardButton>
          </div>
          {!desk && (
            <CardButton tone="mauve" onClick={toggle}>
              {label}
            </CardButton>
          )}
          {/* Rien à demander : la partie est gardée. */}
          <CardLink tone="mauve" href="/games/tetris/prepare">
            Changer les réglages
          </CardLink>
        </>
      }
    />
  );
}

export function RestartCard({
  onStay,
  onRestart,
}: {
  onStay: () => void;
  onRestart: () => void;
}) {
  return (
    <FrameCard
      key="restart"
      className={CARD_SIZE}
      title="Recommencer la partie ?"
      onClose={onStay}
      actions={
        <>
          <CardButton main onClick={onStay}>
            Continuer à jouer
          </CardButton>
          <CardButton tone="mauve" onClick={onRestart}>
            Recommencer
          </CardButton>
        </>
      }
    >
      Ton score actuel sera perdu.
    </FrameCard>
  );
}

export function EndText({ score, lines, best }: { score: number; lines: number; best: number }) {
  return (
    <dl className={styles.bilan}>
      {[
        ["Score", score],
        ["Lignes", lines],
        ["Record", best],
      ].map(([name, value]) => (
        <div key={name}>
          <dt>{name}</dt>
          <dd>{whole(Number(value))}</dd>
        </div>
      ))}
    </dl>
  );
}
