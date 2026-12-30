"use client";

import { useRef, useState, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { X } from "lucide-react";

import { FrameCard } from "@/components/game-frame/frame-card";
import { FOCUS_CARD } from "@/components/profile/profile-shared";
import { BUTTON_MAUVE } from "@/components/wallet/wallet-shared";
import { MIN_OPPONENTS, SAME_PERSON_PER_DAY, TROPHIES } from "@/lib/leaderboard/rules";
import { SHORTEST } from "@/lib/leaderboard/texts";
import { cn } from "cn";
import s from "./leaderboard.module.css";

const GAINS = [
  [TROPHIES.win, "Une victoire à deux joueurs"],
  [TROPHIES.bigWin, "Une victoire à trois joueurs ou plus"],
  [TROPHIES.draw, "Une partie nulle"],
  [0, "Une défaite, sans rien perdre"],
] as const;

const { win, bigWin } = TROPHIES;
const KEVIN = SAME_PERSON_PER_DAY * win;
const NOT_COUNTED = ["première", "deuxième", "troisième", "quatrième", "cinquième"][SAME_PERSON_PER_DAY] ?? "dernière";

/** The button which opens the rule, and its window. */
export function RulesButton({ children, ...props }: { children: ReactNode; className: string; "aria-label"?: string }) {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const close = () => {
    // The button cannot take the focus back while the window is there.
    flushSync(() => setOpen(false));
    button.current?.focus();
  };
  const br = <br className={s.phone} />;

  return (
    <>
      <button ref={button} type="button" aria-haspopup="dialog" onClick={() => setOpen(true)} {...props}>
        {children}
      </button>
      {open && (
        <FrameCard
          title="Gagner des trophées"
          onClose={close}
          className={s.rules}
          actions={
            <button type="button" onClick={close} className={cn(BUTTON_MAUVE, FOCUS_CARD, "min-h-11 lg:min-h-12")}>
              J’ai compris
            </button>
          }
        >
          <button type="button" onClick={close} aria-label="Fermer" className={cn(s.close, FOCUS_CARD)}>
            <X aria-hidden="true" />
          </button>
          <p className={s.intro}>
            Ils servent seulement au classement
            <span className={s.large}> : ils ne s’achètent pas et ne se retirent pas</span>.
          </p>
          <ul className={s.gains}>
            {GAINS.map(([trophies, text]) => (
              <li key={text}>
                {/* eslint-disable-next-line @next/next/no-img-element -- a small drawing */}
                <img src={trophies ? "/pieces/trophee.svg" : "/pieces/trophee-eteint.svg"} alt="" />
                <strong>{trophies}</strong>
                <span>{text}</span>
              </li>
            ))}
          </ul>
          <h3>Pour que ce soit juste</h3>
          <ul className={s.fair}>
            <li>Contre la même personne, {br}{SAME_PERSON_PER_DAY} parties par jour comptent.</li>
            <li>Les robots ne comptent pas, {br}ni une partie de moins {SHORTEST}.</li>
            <li>Pour entrer : {MIN_OPPONENTS} adversaires {br}différents pendant la période.</li>
            <li>À égalité : plus de victoires, puis {br}moins de parties, puis le premier arrivé.</li>
          </ul>
          <div className={s.example}>
            <strong>Exemple</strong>
            <p>
              Aline bat Kevin {SAME_PERSON_PER_DAY + 1} fois : {KEVIN}, car la {NOT_COUNTED} ne compte pas. Elle bat
              Diane : {win}.
            </p>
            <p>Elle gagne ensuite un Ludo à quatre avec Diane, Éric et Grâce : {bigWin}.</p>
            <strong>Total : {KEVIN + win + bigWin} trophées.</strong>
          </div>
          <p className={s.note}>
            Le jour change à minuit, la semaine le lundi, le mois le 1er, à l’heure du Burundi.
          </p>
        </FrameCard>
      )}
    </>
  );
}
