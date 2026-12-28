import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { ArrowLeft, Clock, Globe, Joystick, Users } from "lucide-react";

import { getGameBySlug } from "@/lib/games/registry";
import { GamePageHeader } from "../game-page-header";

export const metadata: Metadata = {
  title: "Tetris | Game Arena",
  description:
    "Le Tetris classique — empile les pièces, complète des lignes et grimpe de niveau. Partie locale sans inscription, ou en ligne jusqu'à 10 joueurs.",
};

const RULES = [
  {
    step: "1",
    title: "Déplace et tourne",
    body: "Flèches gauche et droite pour déplacer la pièce, flèche haut pour la tourner. Sur mobile, utilise les boutons sous le plateau.",
  },
  {
    step: "2",
    title: "Complète des lignes",
    body: "Une ligne pleine disparaît. Quatre lignes d'un coup rapportent 1 500 points — le meilleur coup du jeu.",
  },
  {
    step: "3",
    title: "Tiens la cadence",
    body: "Tous les 20 lignes, le niveau monte et les pièces tombent plus vite. La partie s'arrête quand la pile touche le haut.",
  },
];

function LiveDot() {
  return (
    <span className="relative inline-flex size-1.5 shrink-0">
      <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-400/50 [animation-duration:2.4s]" />
      <span className="relative inline-flex size-1.5 rounded-full bg-emerald-400" />
    </span>
  );
}

/**
 * Fiche d'entrée du Tetris : partie locale (solo, sans compte) et partie en
 * ligne (2 à 10 joueurs, le dernier en vie gagne). Le bouton « en ligne »
 * n'apparaît que si le registre déclare le jeu jouable en ligne.
 */
export default function TetrisPage() {
  const game = getGameBySlug("tetris");
  if (!game) return null;

  return (
    <div className="min-h-screen bg-[#090B12] text-white">
      <GamePageHeader />

      <main className="mx-auto max-w-[1200px] px-4 pb-20 pt-6 sm:px-6 lg:px-8">
        <nav aria-label="Fil d'Ariane" className="text-[13px]">
          <ol className="flex items-center gap-2 text-white/45">
            <li>
              <Link
                href="/games"
                className="transition-colors hover:text-white"
              >
                Jeux
              </Link>
            </li>
            <li aria-hidden className="text-white/25">
              /
            </li>
            <li aria-current="page" className="text-white/70">
              {game.title}
            </li>
          </ol>
        </nav>

        <section className="mt-6">
          <article className="overflow-hidden rounded-2xl bg-[#101521] ring-1 ring-inset ring-white/[0.07]">
            <div className="grid lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)]">
              <div className="order-2 flex flex-col justify-between gap-6 p-5 sm:p-7 lg:order-1 lg:p-8">
                <div>
                  <p className="flex items-center gap-2 text-[11px] font-medium">
                    {game.playableOnline ? (
                      <>
                        <LiveDot />
                        <span className="text-emerald-300/90">En ligne</span>
                      </>
                    ) : (
                      <span className="text-white/45">Bientôt</span>
                    )}
                    <span className="text-white/25" aria-hidden>
                      ·
                    </span>
                    <span className="font-mono text-white/45">
                      {game.category}
                    </span>
                  </p>

                  <h1 className="mt-4 font-display text-4xl font-semibold leading-none tracking-normal sm:text-5xl">
                    {game.title}
                  </h1>

                  <p className="mt-3 max-w-md text-sm leading-6 text-white/60">
                    {game.description} Chaque ligne complète fait disparaître
                    les blocs et te rapporte des points ; plus tu avances, plus
                    les pièces tombent vite.
                  </p>

                  <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-[12px] text-white/45">
                    <span className="flex items-center gap-1.5">
                      <Users
                        className="size-3.5"
                        strokeWidth={1.5}
                        aria-hidden
                      />
                      <span className="font-mono tabular-nums">
                        Solo{game.playableOnline ? " · 2 à 10 en ligne" : ""}
                      </span>
                    </span>
                    <span className="flex items-center gap-1.5">
                      <Joystick
                        className="size-3.5"
                        strokeWidth={1.5}
                        aria-hidden
                      />
                      Clavier ou boutons tactiles
                    </span>
                    <span className="flex items-center gap-1.5">
                      <Clock
                        className="size-3.5"
                        strokeWidth={1.5}
                        aria-hidden
                      />
                      5–15 min
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <Link
                    href="/games/tetris/prepare?mode=solo"
                    className="inline-flex h-10 items-center gap-2 rounded-[10px] bg-white/[0.05] px-4 text-sm font-medium text-white ring-1 ring-inset ring-white/[0.06] outline-none transition-colors hover:bg-white/[0.08] focus-visible:ring-2 focus-visible:ring-violet-400"
                  >
                    <Joystick
                      className="size-4"
                      strokeWidth={1.5}
                      aria-hidden
                    />
                    Jouer en local
                  </Link>

                  {game.playableOnline && (
                    <Link
                      href="/games/tetris/prepare?mode=online"
                      className="inline-flex h-10 items-center gap-2 rounded-[10px] bg-violet-500 px-4 text-sm font-medium text-white outline-none transition-colors hover:bg-violet-400 focus-visible:ring-2 focus-visible:ring-violet-400"
                    >
                      <Globe
                        className="size-4"
                        strokeWidth={1.5}
                        aria-hidden
                      />
                      Jouer en ligne
                    </Link>
                  )}
                </div>
              </div>

              <div className="relative order-1 min-h-[220px] overflow-hidden bg-[#090B12] lg:order-2 lg:min-h-[340px]">
                <Image
                  src="/covers/tetris.jpg"
                  alt=""
                  fill
                  priority
                  sizes="(max-width: 1024px) 100vw, 55vw"
                  className="object-cover"
                />
              </div>
            </div>
          </article>
        </section>

        <section className="mt-10">
          <div className="mb-3 flex items-baseline gap-2">
            <h2 className="font-display text-lg font-semibold">Comment jouer</h2>
            <span className="font-mono text-[12px] tabular-nums text-white/35">
              {RULES.length}
            </span>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            {RULES.map((item) => (
              <article
                key={item.step}
                className="rounded-xl bg-[#101521] p-5 ring-1 ring-inset ring-white/[0.07]"
              >
                <span className="font-mono text-[12px] tabular-nums text-white/35">
                  {item.step}
                </span>
                <h3 className="mt-3 text-sm font-medium">{item.title}</h3>
                <p className="mt-1.5 text-sm leading-6 text-white/55">
                  {item.body}
                </p>
              </article>
            ))}
          </div>
        </section>

        <div className="mt-10 border-t border-white/[0.06] pt-6">
          <Link
            href="/games"
            className="inline-flex items-center gap-2 text-sm text-white/45 transition-colors hover:text-white"
          >
            <ArrowLeft className="size-4" strokeWidth={1.5} aria-hidden />
            Retour au catalogue
          </Link>
        </div>
      </main>
    </div>
  );
}
