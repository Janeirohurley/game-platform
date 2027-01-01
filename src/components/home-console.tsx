"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight } from "lucide-react";

import ControllerViewer, {
  type ControllerButton,
} from "@/components/controller-viewer";
import { BUTTON, BUTTON_YELLOW, FOCUS } from "@/components/arcade-styles";
import { controllerViewerConfig } from "@/lib/controller-config";
import { getGameBySlug } from "@/lib/games/registry";
import { HOME_GAMES, HOME_SCREENS } from "@/lib/home-games";
import { cn } from "cn";

const AUTOPLAY_MS = 4500;

const FALLBACK = (
  <Image
    src="/home/controller-fallback.webp"
    alt="Manette de jeu"
    fill
    sizes="(min-width: 1024px) 66vw, 100vw"
    className="object-contain"
  />
);

function Key({ path }: { path: string }) {
  return (
    <span className="grid size-9 place-items-center rounded-[10px] bg-[#14102b]">
      <svg
        aria-hidden
        viewBox="0 0 24 24"
        className="size-5 fill-none stroke-[#8fd0ff] stroke-[2.5]"
        strokeLinejoin="round"
        strokeLinecap="round"
      >
        <path d={path} />
      </svg>
    </span>
  );
}

/** The controller is the menu: arrows change the game, the cross plays it. */
export default function HomeConsole({ closed }: { closed: readonly string[] }) {
  const router = useRouter();
  /** The places of the games people see: the screens and the colours go by place. */
  const shown = useMemo(() => {
    const open = HOME_GAMES.flatMap(({ slug }, index) =>
      closed.includes(`game:${getGameBySlug(slug)!.id}`) ? [] : [index],
    );
    return open.length > 0 ? open : HOME_GAMES.map((_, index) => index);
  }, [closed]);
  const [chosen, setSelected] = useState(shown[0]);
  const selected = shown.includes(chosen) ? chosen : shown[0];
  const move = useCallback(
    (offset: number) =>
      setSelected((index) => shown[(Math.max(0, shown.indexOf(index)) + offset + shown.length) % shown.length]),
    [shown],
  );
  const [autoplay, setAutoplay] = useState(true);

  const game = HOME_GAMES[selected];
  const gameHref = `/games/${game.slug}`;

  const stopAutoplay = useCallback(() => setAutoplay(false), []);

  const step = useCallback((offset: number) => {
    setAutoplay(false);
    move(offset);
  }, [move]);

  useEffect(() => {
    if (
      !autoplay ||
      // A finger does not hover: the button would change under it.
      window.matchMedia("(prefers-reduced-motion: reduce), (pointer: coarse)").matches
    ) {
      return;
    }

    const timer = window.setInterval(
      () => move(1),
      AUTOPLAY_MS,
    );

    return () => window.clearInterval(timer);
  }, [autoplay, move]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) {
        return;
      }

      if (event.key === "ArrowLeft") step(-1);
      else if (event.key === "ArrowRight") step(1);
      // A focused link or button already handles Enter itself.
      else if (event.key === "Enter" && event.target === document.body) {
        router.push(gameHref);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [gameHref, router, step]);

  const onButtonPress = (button: ControllerButton) => {
    if (button === "cross") router.push(gameHref);
    else step(button === "left" ? -1 : 1);
  };

  // The target must not change under someone about to click it.
  const holdStill = {
    onPointerEnter: stopAutoplay,
    onFocus: stopAutoplay,
  };

  return (
    <section
      className={cn(
        "relative mx-auto grid w-full max-w-[1520px] flex-1 justify-items-center gap-x-0 pb-5",
        "grid-cols-1 grid-rows-[auto_minmax(250px,1fr)_auto_auto]",
        "lg:grid-cols-[auto_minmax(0,1fr)_auto] lg:grid-rows-[2fr_3fr] lg:justify-items-start lg:pb-0 lg:pl-10 lg:pr-8 xl:pl-16 xl:pr-10",
      )}
    >
      <div className="relative z-10 px-4 pt-4 text-center lg:col-start-1 lg:pt-0 lg:row-start-1 lg:self-end lg:px-0 lg:text-left">
        <h1 className="whitespace-nowrap font-(family-name:--font-lilita) text-[46px] leading-[0.95] md:text-[64px] lg:text-[clamp(3.5rem,6.1vw,5.5rem)]">
          On joue <br className="hidden lg:block" />à quoi&nbsp;?
        </h1>

        <p className="mt-5 hidden text-lg text-[#d9d0ff] lg:block">
          Choisis ton jeu sur la console.
        </p>
      </div>

      <div className="relative flex w-full flex-col lg:col-start-2 lg:row-span-2 lg:row-start-1">
        <div className="relative min-h-0 flex-1">
          <div className="absolute inset-0">
            <ControllerViewer
              {...controllerViewerConfig}
              fullscreen={false}
              style={{ touchAction: "pan-y" }}
              ariaLabel="Manette de jeu en 3D, à faire tourner à la souris ou au doigt. Son écran montre le jeu choisi."
              selected={selected}
              screens={HOME_SCREENS}
              onButtonPress={onButtonPress}
              onInteract={stopAutoplay}
              fallback={FALLBACK}
            />
          </div>
        </div>

        <p className="px-4 text-center text-[15px] text-[#d9d0ff] lg:hidden">
          Touche les flèches pour changer de jeu
        </p>

        <div className="pointer-events-none absolute bottom-[7%] left-1/2 hidden -translate-x-1/2 flex-col gap-3 text-base lg:flex">
          <p className="flex items-center gap-2">
            <Key path="M16 5 7 12l9 7z" />
            <Key path="m8 5 9 7-9 7z" />
            change de jeu
          </p>
          <p className="flex items-center gap-2">
            <Key path="m6 6 12 12M18 6 6 18" />
            joue
          </p>
        </div>
      </div>

      <div
        className="relative z-10 mt-5 flex w-full flex-col items-center lg:col-start-3 lg:row-span-2 lg:row-start-1 lg:mt-0 lg:w-auto lg:self-stretch lg:pb-4"
        {...holdStill}
      >
        <div
          role="group"
          aria-label="Choisir un jeu"
          className="flex w-full max-w-[390px] justify-between px-3 md:max-w-[640px] lg:w-auto lg:flex-1 lg:flex-col lg:justify-evenly lg:px-0"
        >
          {shown.map((index) => [HOME_GAMES[index], index] as const).map(([{ slug, name, image }, index]) => (
            <button
              key={slug}
              type="button"
              aria-pressed={index === selected}
              onClick={() => {
                stopAutoplay();
                setSelected(index);
              }}
              className={cn(
                "group flex w-1/6 cursor-pointer flex-col items-center gap-2.5 whitespace-nowrap rounded-2xl text-xs font-medium transition-colors md:text-sm lg:w-auto lg:gap-1.5 lg:leading-none lg:font-(family-name:--font-lilita) lg:text-[17px] lg:font-normal",
                index === selected ? "text-[#ffd54a]" : "text-[#d9d0ff]",
                FOCUS,
              )}
            >
              <span
                className={cn(
                  "relative block size-10 rounded-[10px] outline-3 outline-offset-4 transition-[outline-color] md:size-[72px] md:outline-offset-8 lg:size-[min(76px,6.2svh)] lg:outline-offset-2",
                  index === selected
                    ? "outline-[#ffd54a]"
                    : "outline-transparent group-hover:outline-white/40",
                )}
              >
                <Image src={image} alt="" fill sizes="82px" />
              </span>
              {name}
            </button>
          ))}
        </div>

        <Link
          href="/games"
          className={cn(
            "mt-1.5 flex min-h-10 items-center gap-1.5 whitespace-nowrap rounded-lg px-3 font-semibold underline-offset-4 hover:underline lg:text-[15px]",
            FOCUS,
          )}
        >
          Tous les jeux
          <ArrowRight aria-hidden className="size-4" />
        </Link>
      </div>

      <div
        className="relative z-10 mt-3 flex w-full max-w-[390px] flex-col items-center gap-5 px-6 lg:col-start-1 lg:row-start-2 lg:mt-8 lg:w-auto lg:items-start lg:self-start lg:px-0"
        {...holdStill}
      >
        <Link
          href={`${gameHref}/prepare`}
          className={cn(
            BUTTON,
            BUTTON_YELLOW,
            "h-[62px] w-full text-[27px] lg:h-[74px] lg:w-[300px] lg:text-[30px]",
          )}
        >
          {game.playLabel}
        </Link>

        <Link
          href={`${gameHref}/prepare?mode=online`}
          className={cn(
            BUTTON,
            "h-[54px] w-full bg-white text-[21px] shadow-[0_6px_0_#a79fc9] lg:h-[62px] lg:w-[220px] lg:text-[23px]",
          )}
        >
          Avec un ami
        </Link>
      </div>

      <Image
        src="/home/pieces.svg"
        alt=""
        width={270}
        height={150}
        className="pointer-events-none absolute bottom-3 left-10 hidden h-[clamp(70px,60svh-280px,150px)] w-auto lg:block xl:left-16"
      />

      {/* Silent while the games rotate on their own. */}
      <p className="sr-only" aria-live={autoplay ? "off" : "polite"}>
        {game.name}, {game.players}
      </p>
    </section>
  );
}
