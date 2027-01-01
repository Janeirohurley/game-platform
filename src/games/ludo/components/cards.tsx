"use client";

import type { ReactNode } from "react";
import { Ban, createLucideIcon, DoorOpen, ShieldOff, type LucideIcon } from "lucide-react";

import { CardButton, FrameCard } from "@/components/game-frame/frame-card";
import { CARD_SIZE } from "@/components/game-frame/wooden-frame";
import { cn } from "cn";

import type { Standing } from "../standings";
import styles from "./ludo.module.css";
import type { LudoVariant } from "../data/track";
import { JailImage } from "./jail";
import { PawnImage } from "./wooden-board";

/** The three steps of a podium. */
export const StandingsIcon = createLucideIcon("standings", [
  ["path", { d: "M3 21V13H9V21M9 21V4H15V21M15 21V10H21V21H3", key: "steps" }],
]);

const picture = (name: string) => (
  // eslint-disable-next-line @next/next/no-img-element -- already at its size
  <img src={`/ludo/${name}.webp`} alt="" />
);

/** What `utils/rules.ts` and the server do, no more: it changes with them. */
const CLASSIC = [
  {
    image: picture("de-6"),
    title: "Sors avec un 6",
    text: "Un 6 fait sortir un pion de sa base. Et tu rejoues.",
  },
  {
    image: picture("pion-rouge"),
    title: "Prends",
    text: "Tombe sur un pion adverse : il retourne à sa base, et tu rejoues.",
  },
  {
    image: (
      <svg aria-hidden viewBox="-12 -12 24 24" className="mx-[7px] size-[34px] shrink-0">
        <path
          d="M0 -10L3 -3.5L10 -3L4.5 1.5L6.5 8.5L0 4.5L-6.5 8.5L-4.5 1.5L-10 -3L-3 -3.5Z"
          fill="#5b3fd0"
        />
      </svg>
    ),
    title: "À l’abri",
    text: "Sur une étoile ou une flèche, personne ne peut te prendre.",
  },
  {
    image: picture("pion-jaune"),
    title: "Arrive juste",
    text: "Il faut le bon nombre pour entrer au centre. Et tu rejoues.",
  },
];

const [LEAVE, , , ARRIVE] = CLASSIC;
const drawn = (Drawing: LucideIcon) => (
  <Drawing aria-hidden strokeWidth={2.2} className="mx-[7px] size-[34px] shrink-0 text-[#5b3fd0]" />
);

export const RULES: Record<LudoVariant, typeof CLASSIC> = {
  classic: CLASSIC,
  kinyinya: [
    LEAVE,
    {
      image: picture("pion-rouge"),
      title: "Prends",
      text: "Tombe sur un pion adverse : il va dans ton cachot, et tu rejoues.",
    },
    {
      image: <JailImage className="shrink-0" />,
      title: "Le cachot",
      text: "Il est sous ton nom. Sur un petit écran, touche un joueur pour voir son cachot. Avec un 6, tu peux récupérer un pion pris. Il rentre dans ta base : il faut un autre 6 pour le sortir.",
    },
    {
      image: drawn(ShieldOff),
      title: "Pas d’abri",
      text: "On peut te prendre sur toutes les cases du chemin, même sur une flèche.",
    },
    {
      image: drawn(DoorOpen),
      title: "Ton entrée",
      text: "Quand tu sors un pion, tu prends tous les pions posés sur ton entrée, même s’ils sont plusieurs.",
    },
    {
      image: drawn(Ban),
      title: "Route fermée",
      text: "Deux pions du même joueur sur une case ferment la route : les autres ne passent pas.",
    },
    ARRIVE,
  ],
};

export function StandingsList({
  rows,
  isMe,
}: {
  rows: Standing[];
  isMe: (player: Standing["player"]) => boolean;
}) {
  return (
    <ol className={styles.classement}>
      {rows.map(({ player, rank, percent }) => (
        <li key={player.id} className={cn(isMe(player) && styles.moi)}>
          <b>{rank}</b>
          <PawnImage color={player.color} />
          <span title={player.name}>{isMe(player) ? "Toi" : player.name}</span>
          <strong>{percent} %</strong>
        </li>
      ))}
    </ol>
  );
}

export function StandingsCard({
  children,
  onClose,
}: {
  children: ReactNode;
  onClose: () => void;
}) {
  return (
    <FrameCard
      key="standings"
      className={CARD_SIZE}
      title="Classement"
      onClose={onClose}
      actions={
        <CardButton main onClick={onClose}>
          Continuer
        </CardButton>
      }
    >
      {children}
      <p className="mt-3 text-[13.5px]">Le chemin fait par les 4 pions.</p>
    </FrameCard>
  );
}
