import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import { ArrowLeft, Clock, Globe, Monitor, Users } from "lucide-react";

import { auth } from "@/lib/auth";
import { getGameBySlug } from "@/lib/games/registry";
import { GamePageHeader } from "../game-page-header";
import { CheckersEntryActions } from "./checkers-entry-actions";

export const metadata: Metadata = {
  title: "Checkers | Game Arena",
  description:
    "Le jeu de dames — capture obligatoire, rafles et promotion en dame. À deux sur un écran ou en ligne en temps réel.",
};

/** The three rules that actually change how you play. */
function LiveDot() {
  return (
    <span className="relative inline-flex size-1.5 shrink-0">
      <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-400/50 [animation-duration:2.4s]" />
      <span className="relative inline-flex size-1.5 rounded-full bg-emerald-400" />
    </span>
  );
}

const RULES = [
  {
    step: "1",
    title: "Avance en diagonale",
    body: "Les pions avancent d'une case en diagonale, jamais en arrière. Seule la dame recule librement.",
  },
  {
    step: "2",
    title: "La prise est obligatoire",
    body: "Si une capture existe, il faut la jouer — et s'il y a plusieurs rafles, la plus longue s'impose. Les pions capturent aussi en arrière.",
  },
  {
    step: "3",
    title: "Promotion en dame",
    body: "Un pion qui termine son coup sur la dernière rangée devient dame. Gagne en capturant tout, ou en bloquant l'adversaire.",
  },
];

export default async function CheckersPage() {
  const game = getGameBySlug("checkers");
  if (!game) return null;

  const session = await auth.api.getSession({ headers: await headers() });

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
                        {game.minPlayers} joueurs
                      </span>
                    </span>
                    <span className="flex items-center gap-1.5">
                      <Clock
                        className="size-3.5"
                        strokeWidth={1.5}
                        aria-hidden
                      />
                      10–20 min
                    </span>
                    <span className="flex items-center gap-1.5">
                      <Globe
                        className="size-3.5"
                        strokeWidth={1.5}
                        aria-hidden
                      />
                      Arbitrée par le serveur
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

                <CheckersEntryActions
                  signedIn={Boolean(session?.user)}
                  playableOnline={game.playableOnline}
                />
              </div>

              <div className="relative order-1 flex min-h-[220px] items-center justify-center overflow-hidden bg-[#090B12] p-6 lg:order-2 lg:min-h-[340px]">
                <div
                  aria-hidden
                  className="grid aspect-square w-full max-w-sm grid-cols-6 overflow-hidden rounded-2xl ring-1 ring-inset ring-white/[0.07]"
                >
                  {Array.from({ length: 36 }, (_, cell) => {
                    const row = Math.floor(cell / 6);
                    const col = cell % 6;
                    const dark = (row + col) % 2 === 1;
                    const white = dark && row >= 4;
                    const black = dark && row <= 1;

                    return (
                      <div
                        key={cell}
                        className={`flex items-center justify-center ${
                          dark ? "bg-amber-900/90" : "bg-amber-100"
                        }`}
                      >
                        {(white || black) && (
                          <span
                            className={`size-[72%] rounded-full border-2 ${
                              white
                                ? "border-slate-300 bg-gradient-to-br from-slate-50 to-slate-300"
                                : "border-slate-900 bg-gradient-to-br from-slate-700 to-slate-950"
                            }`}
                          />
                        )}
                      </div>
                    );
                  })}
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
          <p className="mt-3 text-[11px] text-white/30">
            Photo&nbsp;: TaurusEmerald —{" "}
            <a
              href="https://creativecommons.org/licenses/by-sa/4.0/"
              className="underline underline-offset-2 transition-colors hover:text-white/60"
              target="_blank"
              rel="noreferrer"
            >
              CC BY-SA 4.0
            </a>{" "}
            (recadrée)
          </p>
        </div>
      </main>
    </div>
  );
}
