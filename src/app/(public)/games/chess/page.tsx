import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, Bot, Globe, Monitor, Users } from "lucide-react";

import { getGameBySlug } from "@/lib/games/registry";
import { GamePageHeader } from "../game-page-header";

export const metadata: Metadata = {
  title: "Chess | Game Arena",
  description:
    "Échecs 3D sur Game Arena : deux joueurs sur un écran, contre Stockfish ou en ligne, avec toutes les règles.",
};

const START_BOARD: (string | null)[][] = [
  ["♜", "♞", "♝", "♛", "♚", "♝", "♞", "♜"],
  ["♟", "♟", "♟", "♟", "♟", "♟", "♟", "♟"],
  [null, null, null, null, null, null, null, null],
  [null, null, null, null, null, null, null, null],
  [null, null, null, null, null, null, null, null],
  [null, null, null, null, null, null, null, null],
  ["♙", "♙", "♙", "♙", "♙", "♙", "♙", "♙"],
  ["♖", "♘", "♗", "♕", "♔", "♗", "♘", "♖"],
];

const RULES = [
  {
    step: "1",
    title: "Mater le roi",
    body: "Le but est d'attaquer le roi adverse sans qu'aucun coup ne puisse le sauver. Échec et mat, la partie s'arrête.",
  },
  {
    step: "2",
    title: "Roque et promotion",
    body: "Le roi peut roquer avec une tour, et un pion qui atteint la dernière rangée devient dame, tour, fou ou cavalier.",
  },
  {
    step: "3",
    title: "Une vraie scène 3D",
    body: "Plateau et pièces rendus en 3D, caméra libre et animations. Stockfish calcule les réponses de l'IA dans le navigateur.",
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

/** Catalog entry page for Chess: local (hotseat/Stockfish) and online rooms. */
export default function ChessPage() {
  const game = getGameBySlug("chess");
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
                    {game.description}
                  </p>

                  <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-[12px] text-white/45">
                    <span className="flex items-center gap-1.5">
                      <Users
                        className="size-3.5"
                        strokeWidth={1.5}
                        aria-hidden
                      />
                      <span className="font-mono tabular-nums">
                        {game.minPlayers === game.maxPlayers
                          ? game.minPlayers
                          : `${game.minPlayers} à ${game.maxPlayers}`}{" "}
                        joueurs
                      </span>
                    </span>
                    <span className="flex items-center gap-1.5">
                      <Bot
                        className="size-3.5"
                        strokeWidth={1.5}
                        aria-hidden
                      />
                      IA Stockfish locale
                    </span>
                    <span className="flex items-center gap-1.5">
                      <Monitor
                        className="size-3.5"
                        strokeWidth={1.5}
                        aria-hidden
                      />
                      Un seul écran
                    </span>
                  </div>
                </div>

                <div>
                  <div className="flex flex-wrap items-center gap-3">
                    <Link
                      href="/games/chess/prepare?mode=shared"
                      className="inline-flex h-10 items-center gap-2 rounded-[10px] bg-violet-500 px-4 text-sm font-medium text-white outline-none transition-colors hover:bg-violet-400 focus-visible:ring-2 focus-visible:ring-violet-400"
                    >
                      <Monitor
                        className="size-4"
                        strokeWidth={1.5}
                        aria-hidden
                      />
                      Jouer en local
                    </Link>

                    <Link
                      href="/games/chess/prepare?mode=online"
                      className="inline-flex h-10 items-center gap-2 rounded-[10px] bg-white/[0.05] px-4 text-sm font-medium text-white ring-1 ring-inset ring-white/[0.06] outline-none transition-colors hover:bg-white/[0.08] focus-visible:ring-2 focus-visible:ring-violet-400"
                    >
                      <Globe
                        className="size-4"
                        strokeWidth={1.5}
                        aria-hidden
                      />
                      Jouer en ligne
                    </Link>
                  </div>

                  <p className="mt-3 max-w-[22rem] text-[12px] leading-5 text-white/35">
                    Le serveur valide chaque coup et tient l&apos;état de la
                    partie.
                  </p>
                </div>
              </div>

              <div className="relative order-1 flex min-h-[220px] items-center justify-center overflow-hidden bg-[#090B12] p-6 lg:order-2 lg:min-h-[340px]">
                <div
                  aria-hidden
                  className="grid aspect-square w-full max-w-sm grid-cols-8 overflow-hidden rounded-2xl ring-1 ring-inset ring-white/[0.07]"
                >
                  {START_BOARD.flatMap((row, rowIndex) =>
                    row.map((piece, columnIndex) => {
                      const dark = (rowIndex + columnIndex) % 2 === 1;
                      const whitePiece =
                        piece !== null && "♙♖♘♗♕♔".includes(piece);

                      return (
                        <div
                          key={`${rowIndex}-${columnIndex}`}
                          className={`flex items-center justify-center text-[clamp(1.2rem,4vw,2.2rem)] leading-none ${
                            dark ? "bg-amber-900/90" : "bg-amber-100"
                          }`}
                        >
                          {piece && (
                            <span
                              className={
                                whitePiece
                                  ? "text-white drop-shadow-[0_1px_1px_rgba(0,0,0,.65)]"
                                  : "text-slate-950"
                              }
                            >
                              {piece}
                            </span>
                          )}
                        </div>
                      );
                    }),
                  )}
                </div>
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
