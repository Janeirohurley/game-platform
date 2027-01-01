"use client";

import Image from "next/image";
import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import { ArrowLeft01Icon } from "@hugeicons/core-free-icons";

import ArcadeShell from "@/components/arcade-shell";
import { FOCUS } from "@/components/arcade-styles";
import Dice from "@/components/dice";
import GameUniverseBackground from "@/components/game-universe-background";
import PlayingCard from "@/components/playing-card";
import { cn } from "cn";

const LILITA = "font-(family-name:--font-lilita)";

const CYAN = { body: "#5bd8f3", pip: "#07101b", light: "#63dcff" };
const VIOLET = { body: "#bd67ff", pip: "#08040e", light: "#c77dff" };
const ORANGE = { body: "#ffad4d", pip: "#161006", light: "#ffb45c" };

/** Built once: a new object would make the dice rebuild its whole scene. */
function cycle(base: typeof CYAN, ...palettes: (typeof CYAN)[]) {
  return { enabled: true, duration: 5000, base, palettes };
}

/**
 * The big dice rests on the colour of the page and visits the two others.
 * The logo runs on the same clock and never wears the colour of the big one.
 */
function tone(main: typeof CYAN, a: typeof CYAN, b: typeof CYAN) {
  return {
    big: cycle(main, main, a, main, main, b),
    logo: cycle(a, a, b, b, b, a),
  };
}

const TONES = {
  cyan: tone(CYAN, VIOLET, ORANGE),
  violet: tone(VIOLET, ORANGE, CYAN),
  orange: tone(ORANGE, CYAN, VIOLET),
};
const ACE_LOGO = cycle(CYAN, VIOLET, ORANGE);

/** Seen from a little above, so that two faces show. */
const CAMERA = { y: 3.6, distance: 6.8 };

const FILL: CSSProperties = { minHeight: 0, width: "100%", height: "100%" };

export type AuthVisual = keyof typeof TONES | "ace" | "ace-back";

/** Black index printed in two opposite corners, like on a playing card. */
function CardCorner({ ace, className }: { ace: boolean; className: string }) {
  return (
    <svg
      aria-hidden
      viewBox={ace ? "0 0 24 44" : "0 0 24 24"}
      className={cn("absolute w-[18px] fill-[#14102b] lg:w-6", className)}
    >
      {ace ? (
        <>
          <text x="12" y="19" fontSize="24" textAnchor="middle" className={LILITA}>
            A
          </text>
          <path d="M12 24c3 4 9 7 9 11.5 0 3.5-4.5 5-7.3 2.3.3 2.3 1 3.7 2.3 5.2H8c1.3-1.5 2-2.9 2.3-5.2C7.500 40.500 3 39 3 35.5 3 31 9 28 12 24z" />
        </>
      ) : (
        <>
          <rect width="24" height="24" rx="6" />
          {[6.5, 17.5].flatMap((x) =>
            [6.5, 17.5].map((y) => (
              <circle key={`${x}-${y}`} cx={x} cy={y} r="2.3" fill="#fffdf7" />
            )),
          )}
          <circle cx="12" cy="12" r="2.3" fill="#fffdf7" />
        </>
      )}
    </svg>
  );
}

function Pawn({ color, className }: { color: string; className: string }) {
  return (
    <Image
      src={`/home/pawn-${color}.svg`}
      alt=""
      width={80}
      height={110}
      className={cn("absolute h-auto", className)}
    />
  );
}

interface AuthShellProps {
  heading?: ReactNode;
  /** A mail left: the card says everything, and its letter takes the place of the dice on phones. */
  mail?: boolean;
  description?: ReactNode;
  children: ReactNode;
  visual: AuthVisual;
  /** Smaller object on phones, for the long forms. */
  compact?: boolean;
  backHref?: string;
  backLabel?: string;
  /** Sentence under the 3D object, on large screens. */
  phrase: string;
}

/**
 * Shared look of the authentication screens: the form printed on a big
 * playing card, next to the 3D dice or the ace of spades. Presentational
 * only, every form lives in its page.
 */
export default function AuthShell({
  heading,
  mail = false,
  description,
  children,
  visual,
  compact = false,
  backHref = "/",
  backLabel = "Retour à Game Arena",
  phrase,
}: AuthShellProps) {
  const ace = visual === "ace" || visual === "ace-back";

  return (
    <ArcadeShell
      header={
        <>
          <div className="pointer-events-none fixed inset-0">
            <GameUniverseBackground onDark />
          </div>

          <header className="relative z-10 flex h-16 items-center justify-between gap-4 px-4 sm:px-6 lg:absolute lg:inset-x-0 lg:top-0 lg:h-[88px] lg:px-10 xl:px-16">
            <Link
              href="/"
              className={cn(
                LILITA,
                FOCUS,
                "flex items-center gap-2 rounded-lg text-xl lg:text-2xl",
              )}
            >
              <span aria-hidden className="relative size-9 shrink-0">
                <Dice
                  size={2.4}
                  clickable={false}
                  autoRotate
                  autoRotateSpeed={0.5}
                  style={FILL}
                  colorAnimation={
                    visual === "ace" || visual === "ace-back"
                      ? ACE_LOGO
                      : TONES[visual].logo
                  }
                />
              </span>
              Game Arena
            </Link>

            <Link
              href={backHref}
              className={cn(
                FOCUS,
                "flex items-center gap-1.5 rounded-lg text-right text-sm font-medium text-[#d9d0ff] transition-colors hover:text-white lg:text-base",
              )}
            >
              <HugeiconsIcon icon={ArrowLeft01Icon} size={17} strokeWidth={1.8} />
              {backLabel}
            </Link>
          </header>
        </>
      }
    >
      <div
        className={cn(
          "relative z-10 mx-auto grid w-full max-w-[1520px] flex-1 grid-cols-[minmax(0,1fr)] content-start px-4 pb-8 lg:grid-cols-[512px_1fr] lg:content-stretch lg:gap-x-6 lg:pl-[clamp(24px,6.25vw,90px)] lg:pr-2 lg:pb-0",
          compact ? "[--object:130px]" : "[--object:190px]",
          "lg:[--object:min(500px,56svh,34.8vw)]",
        )}
      >
        {/* The object comes first on phones, on the right on large screens. */}
        <div
          aria-hidden
          className={cn(
            "relative mx-auto mb-[22px] w-(--object) lg:sticky lg:top-0 lg:order-2 lg:mb-0 lg:h-svh lg:w-full",
            mail && "max-lg:hidden",
          )}
        >
          <div className="relative mx-auto size-(--object) lg:absolute lg:left-1/2 lg:top-[47.8svh] lg:-translate-1/2">
            {!ace && (
              <div className="absolute inset-x-[14%] bottom-[4%] h-[9%] rounded-[50%] bg-[#14102b]/45 blur-md" />
            )}
            <Pawn
              color="green"
              className="-left-[38%] bottom-[2%] w-[34%] lg:-bottom-[4%] lg:-left-[7%] lg:w-[17%]"
            />
            <Pawn
              color="red"
              className="-right-[38%] bottom-[2%] w-[34%] lg:-bottom-[9%] lg:right-[7%] lg:w-[17%]"
            />
            <Pawn
              color="yellow"
              className="hidden lg:-right-[9%] lg:-bottom-[2%] lg:block lg:w-[15%]"
            />

            <div className="relative size-full">
              {ace ? (
                <PlayingCard
                  flipped={visual === "ace-back"}
                  clickable={visual === "ace"}
                  backColor="#5b3fd0"
                  style={FILL}
                />
              ) : (
                <Dice
                  autoRotate
                  autoRotateSpeed={0.35}
                  camera={CAMERA}
                  style={FILL}
                  bodyColor={TONES[visual].big.base.body}
                  pipColor={TONES[visual].big.base.pip}
                  colorAnimation={TONES[visual].big}
                />
              )}
            </div>
          </div>

          <p
            className={cn(
              LILITA,
              "absolute inset-x-0 top-[84svh] hidden text-center text-[29px] leading-tight text-balance lg:block",
            )}
          >
            {phrase}
          </p>
        </div>

        <div className={cn("flex items-center justify-center lg:order-1 lg:min-h-svh", mail ? "pt-24 lg:pb-2.5" : "lg:py-[88px]")}>
          <div
            className={cn(
              "relative w-full bg-[#fffdf7] text-[#14102b] shadow-[0_18px_44px_#14102b80]",
              mail
                ? "max-w-[470px] rounded-[28px] px-6 pb-3.5 max-[359px]:px-[18px] lg:max-w-[512px] lg:px-[52px]"
                : "max-w-[512px] rounded-[24px] p-8 lg:rounded-[30px] lg:p-[60px]",
            )}
          >
            {!mail && (
              <>
                <CardCorner ace={ace} className="left-2.5 top-2.5 lg:left-5 lg:top-5" />
                <CardCorner
                  ace={ace}
                  className="bottom-2.5 right-2.5 rotate-180 lg:bottom-5 lg:right-5"
                />

                <h1
                  className={cn(LILITA, "text-[29px] leading-[1.1] lg:text-[37px]")}
                >
                  {heading}
                </h1>
                {description && (
                  <p className="mt-2 leading-snug text-[#6b6380]">{description}</p>
                )}
              </>
            )}
            {/* Always at the same place: the form remembers what it sent. */}
            <div className={mail ? undefined : "mt-5"}>{children}</div>
          </div>
        </div>
      </div>
    </ArcadeShell>
  );
}

/** Same background as the pages, while they read the address. */
export function AuthLoading() {
  return <div className="min-h-svh bg-[#33207a]" />;
}
