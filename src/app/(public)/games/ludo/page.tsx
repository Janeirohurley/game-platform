import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { headers } from "next/headers";
import { ArrowLeft, Clock, Users } from "lucide-react";

import { auth } from "@/lib/auth";
import { getGameBySlug } from "@/lib/games/registry";
import { GamePageHeader } from "../game-page-header";
import { LudoEntryActions } from "./ludo-entry-actions";

/**
 * Les chiffres viennent du registre, pas d'une phrase écrite à la main : si
 * le jeu passe à 6 joueurs, la description et la fiche suivent sans qu'on y
 * touche.
 */
export function generateMetadata(): Metadata {
  const game = getGameBySlug("ludo");
  const players = game ? `${game.minPlayers} à ${game.maxPlayers}` : "2 à 4";

  return {
    title: "Ludo | Game Arena",
    description: `Le classique jeu de plateau Ludo : joue en local ou rejoins des salles en ligne en temps réel, de ${players} joueurs.`,
  };
}

/** Durée indicative d'une partie. */
const DURATION = "15 à 30 minutes";

const RULES = [
  {
    title: "Lance le dé",
    body: "Un 6 sort un pion de la base et te donne un lancer bonus. En ligne, c'est le serveur qui tire le dé : personne ne peut le truquer.",
  },
  {
    title: "Avance et capture",
    body: "Si tu atterris sur un pion adverse, il retourne à sa base. Les étoiles et les cases de départ sont des cases sûres.",
  },
  {
    title: "Rentre tes quatre pions",
    body: "Il faut le chiffre exact pour entrer à la maison. Le premier qui rentre ses quatre pions gagne.",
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
 * Les sièges autour de la table : un point par place possible. Points pleins
 * = minimum de joueurs, cercles vides = places en option jusqu'au maximum.
 */
function Seats({ min, max }: { min: number; max: number }) {
  const shown = Math.min(max, 8);

  return (
    <span className="flex items-center gap-2.5">
      <span aria-hidden className="flex items-center gap-[3px]">
        {Array.from({ length: shown }, (_, index) => (
          <span
            key={index}
            className={[
              "size-2 rounded-full",
              index < min ? "bg-white/80" : "border border-white/20",
            ].join(" ")}
          />
        ))}
      </span>

      <span className="font-mono text-[12px] tabular-nums text-white/60">
        {min === max ? min : `${min} à ${max}`} joueurs
      </span>
    </span>
  );
}

const SPECS = [
  { label: "Plateau", value: "Une couleur et quatre pions par joueur, un seul dé." },
  { label: "Durée", value: DURATION },
  {
    label: "En local",
    value: "Tous sur le même écran, sur un plateau en 3D.",
  },
];

export default async function LudoPage() {
  const game = getGameBySlug("ludo");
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
                    {game.description} Sors tes pions de la base, évite les
                    captures et sois le premier à rentrer les quatre pions à la
                    maison.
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
                      <Clock
                        className="size-3.5"
                        strokeWidth={1.5}
                        aria-hidden
                      />
                      {DURATION}
                    </span>
                  </div>
                </div>

                <LudoEntryActions
                  signedIn={Boolean(session?.user)}
                  playableOnline={game.playableOnline}
                />
              </div>

              <div className="relative order-1 min-h-[220px] overflow-hidden bg-[#090B12] lg:order-2 lg:min-h-[340px]">
                <Image
                  src="/covers/ludo.jpg"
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
            {RULES.map((rule, index) => (
              <article
                key={rule.title}
                className="rounded-xl bg-[#101521] p-5 ring-1 ring-inset ring-white/[0.07]"
              >
                <span className="font-mono text-[12px] tabular-nums text-white/35">
                  {index + 1}
                </span>
                <h3 className="mt-3 text-sm font-medium">{rule.title}</h3>
                <p className="mt-1.5 text-sm leading-6 text-white/55">
                  {rule.body}
                </p>
              </article>
            ))}
          </div>
        </section>

        <section className="mt-10">
          <div className="mb-3 flex items-baseline gap-2">
            <h2 className="font-display text-lg font-semibold">Fiche du jeu</h2>
          </div>

          <dl className="overflow-hidden rounded-xl bg-[#101521] text-sm ring-1 ring-inset ring-white/[0.07]">
            <div className="grid grid-cols-[7rem_minmax(0,1fr)] gap-4 border-b border-white/[0.06] px-5 py-3.5">
              <dt className="text-[12px] text-white/45">Joueurs</dt>
              <dd>
                <Seats min={game.minPlayers} max={game.maxPlayers} />
              </dd>
            </div>

            {SPECS.map((spec) => (
              <div
                key={spec.label}
                className="grid grid-cols-[7rem_minmax(0,1fr)] gap-4 border-b border-white/[0.06] px-5 py-3.5 last:border-b-0"
              >
                <dt className="text-[12px] text-white/45">{spec.label}</dt>
                <dd className="text-white/70">{spec.value}</dd>
              </div>
            ))}

            <div className="grid grid-cols-[7rem_minmax(0,1fr)] gap-4 px-5 py-3.5">
              <dt className="text-[12px] text-white/45">En ligne</dt>
              <dd className="text-white/70">
                {game.playableOnline
                  ? "Salles en temps réel. Le serveur tire le dé."
                  : "Pas encore disponible."}
              </dd>
            </div>
          </dl>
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
            Photo&nbsp;: Adib —{" "}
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
