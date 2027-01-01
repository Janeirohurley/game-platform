"use client";

import { useState } from "react";
import Link from "next/link";
import { ChevronLeft, Eye, Zap } from "lucide-react";

import { BUTTON, BUTTON_YELLOW, FOCUS } from "@/components/arcade-styles";
import { Coin } from "@/components/coins";
import { BoxFace, BOX_SIZE } from "@/components/game-box";
import { LoneCan } from "@/components/errors/art";
import { PayCard } from "@/components/paid/pay-card";
import { Face } from "@/components/profile/profile-shared";
import { FrozenAlert } from "@/components/wallet/frozen-points";
import { FROZEN, gainsOf, ofName, whole } from "@/lib/games/paid";
import { gameName, getGameBySlug, tableTitle, variantName } from "@/lib/games/registry";
import { entryOf } from "@/lib/parties/parties";
import { freeSeats, seatsToTakeOver } from "@/lib/realtime/quick-play";
import { termsOf } from "@/lib/games/stake";
import type { RoomListing } from "@/lib/realtime/types";
import { cn } from "cn";

import { AskCard } from "./ask-card";
import { RefusalBanner } from "./refusal-banner";

const LILITA = "font-(family-name:--font-lilita)";

/** Tables one can sit at first, then the matches being played. */
const PHASE_ORDER: Record<string, number> = {
  waiting: 0,
  ready: 0,
  playing: 1,
  finished: 2,
};

const PHASE_TEXT: Record<string, string> = {
  playing: "En cours",
  finished: "Finie",
};

const phaseOf = (room: RoomListing) => room.metadata?.phase ?? "waiting";

type PriceFilter = "all" | "free" | "paid";

const FILTERS: { id: PriceFilter; label: string }[] = [
  { id: "all", label: "Toutes" },
  { id: "free", label: "Gratuites" },
  { id: "paid", label: "Payantes" },
];

const CARD =
  "rounded-[20px] bg-[#fffdf7] text-[#14102b] shadow-[0_10px_22px_#0b05248c]";

/** « Tables ouvertes » of one game. */
export function TableList({
  gameId,
  rooms,
  loading,
  listError,
  refusal,
  onWatchInstead,
  onCloseRefusal,
  paidOpen,
  signedIn,
  onQuickPlay,
  onAsk,
  onWatch,
}: {
  gameId: string;
  rooms: RoomListing[];
  loading: boolean;
  listError: string | null;
  /** Why the last try got no seat. */
  refusal: string | null;
  /** Undefined when that match cannot be watched. */
  onWatchInstead?: () => void;
  onCloseRefusal: () => void;
  /** The paid matches are open: prices show. */
  paidOpen: boolean;
  signedIn: boolean;
  onQuickPlay: () => void;
  /** `terms`: the price the player just said yes to. */
  onAsk: (roomId: string, terms?: string) => void;
  onWatch: (roomId: string) => void;
}) {
  const game = getGameBySlug(gameId);
  const title = game ? gameName(game) : gameId;
  /** The running match whose free seat the viewer wants. */
  const [takeOver, setTakeOver] = useState<string | null>(null);
  /** The paid table whose price is being read. */
  const [paying, setPaying] = useState<RoomListing | null>(null);
  const [filter, setFilter] = useState<PriceFilter>("all");
  // The server keeps a deserted table for a while: nobody is left there to
  // accept a request.
  const tables = rooms
    .filter((room) => (room.metadata?.players ?? 0) > 0)
    .sort(
      (a, b) =>
        (PHASE_ORDER[phaseOf(a)] ?? 3) - (PHASE_ORDER[phaseOf(b)] ?? 3) ||
        a.roomId.localeCompare(b.roomId),
    );
  const shown =
    filter === "all" || !paidOpen
      ? tables
      : tables.filter((room) => (entryOf(room) !== null) === (filter === "paid"));
  const open = tables.filter(
    (room) => freeSeats(room) !== null && !room.metadata?.stake,
  ).length;
  const payingEntry = paying && entryOf(paying);

  return (
    <div className="mx-auto w-full max-w-[1440px] flex-1 px-3.5 pb-10 md:px-8 xl:px-24">
      <Link
        href="/games"
        className={cn(
          FOCUS,
          "mb-1 inline-flex min-h-11 items-center gap-1.5 rounded-lg font-semibold text-[#ffd54a] md:text-[17px]",
        )}
      >
        <ChevronLeft aria-hidden strokeWidth={2.4} className="size-5" />
        Changer de jeu
      </Link>

      {refusal === FROZEN && <FrozenAlert />}
      {refusal && refusal !== FROZEN && (
        <RefusalBanner text={refusal} onWatch={onWatchInstead} onClose={onCloseRefusal} />
      )}

      <div className="xl:grid xl:grid-cols-[340px_minmax(0,1fr)] xl:gap-x-16">
        <div>
          {game && (
            <div aria-hidden className="mb-3.5 [--box:clamp(96px,20vh,172px)] max-xl:hidden">
              <div className={BOX_SIZE}>
                <BoxFace game={game} />
              </div>
            </div>
          )}
          <h1 className={cn(LILITA, "text-[34px] leading-[1.1] md:text-[42px]")}>
            Tables ouvertes
          </h1>
          <p className="mt-0.5 text-[#d6cff0]">
            {title}
            <span className="max-md:hidden">. La liste se met à jour toute seule.</span>
          </p>
          <section className={cn(CARD, "mt-3 rounded-[24px] p-4 md:rounded-[28px] md:px-6 md:pt-5 md:pb-6 xl:mt-[22px]")}>
            <h2 className={cn(LILITA, "flex items-center gap-1.5 text-[22px] md:text-[26px]")}>
              <Zap aria-hidden strokeWidth={2.2} className="size-6 text-[#b87c00]" />
              Partie rapide
            </h2>
            <p className="mt-0.5 mb-3 text-sm text-[#6b6380] md:text-[15.5px]">
              {paidOpen && "Toujours une partie gratuite. "}
              {open > 0
                ? "On te place à la table la plus remplie. L’hôte doit t’accepter."
                : "On t’ouvre une table, et les autres peuvent te rejoindre."}
            </p>
            <button
              type="button"
              data-press="quick"
              onClick={onQuickPlay}
              className={cn(
                BUTTON,
                BUTTON_YELLOW,
                "min-h-[46px] w-full cursor-pointer rounded-[15px] text-xl shadow-[0_5px_0_#b87c00] focus-visible:outline-[#5b3fd0]",
              )}
            >
              Jouer maintenant
            </button>
          </section>
        </div>

        <div className="mt-4 xl:mt-0">
          {paidOpen && (
            <div
              role="group"
              aria-label="Prix des tables"
              className="mb-3 flex h-11 rounded-full bg-[#14102b] p-1 md:h-12 md:w-[380px]"
            >
              {FILTERS.map(({ id, label }) => (
                <button
                  key={id}
                  type="button"
                  aria-pressed={filter === id}
                  onClick={() => setFilter(id)}
                  className={cn(
                    FOCUS,
                    "flex-1 cursor-pointer rounded-full px-2 text-[14.5px] font-semibold transition-colors not-aria-pressed:hover:bg-white/10 aria-pressed:bg-[#ffd54a] aria-pressed:font-bold aria-pressed:text-[#14102b] md:text-base motion-reduce:transition-none",
                  )}
                >
                  {label}
                </button>
              ))}
            </div>
          )}

          <section aria-label="Tables">
            {listError ? (
              <div role="status" className={cn(CARD, "rounded-[22px] px-[18px] pt-5 pb-6 text-center md:py-9")}>
                <div className="mx-auto mb-2 w-[150px] [--thread:#b87c00]">
                  <LoneCan />
                </div>
                <h2 className={cn(LILITA, "text-[23px] leading-7")}>La liste ne répond pas</h2>
                <p className="mt-0.5 text-[#5d5475]">
                  On réessaie tout seul
                  <span aria-hidden className="ml-1.5 inline-flex gap-1">
                    {[0, 200, 400].map((delay) => (
                      <i
                        key={delay}
                        style={{ animationDelay: `${delay}ms` }}
                        className="size-[5px] rounded-full bg-[#5b3fd0] motion-safe:animate-pulse"
                      />
                    ))}
                  </span>
                </p>
              </div>
            ) : loading && tables.length === 0 ? (
              <p role="status" className={cn(CARD, "px-4 py-8 text-center")}>
                On cherche les tables…
              </p>
            ) : shown.length === 0 ? (
              <p className={cn(CARD, "px-4 py-8 text-center")}>
                {tables.length === 0
                  ? "Aucune table pour l’instant. Ouvre la première\u00a0!"
                  : filter === "paid"
                    ? "Aucune table payante pour l’instant."
                    : "Aucune table gratuite pour l’instant."}
              </p>
            ) : (
              <ul className="grid gap-3 md:gap-3.5">
                {shown.map((room) => (
                  <Table
                    key={room.roomId}
                    room={room}
                    paidOpen={paidOpen}
                    onAsk={() => {
                      if (!entryOf(room)) onAsk(room.roomId);
                      else if (signedIn) setPaying(room);
                      // The sign-in card comes before any price.
                      else onAsk(room.roomId, "");
                    }}
                    onTakeOver={() =>
                      // With a stake, the table itself asks before the seat.
                      room.metadata?.stake
                        ? onAsk(room.roomId)
                        : setTakeOver(room.roomId)
                    }
                    onWatch={() => onWatch(room.roomId)}
                  />
                ))}
              </ul>
            )}
          </section>

          <section className="mt-[18px] text-center md:rounded-[26px] md:border-2 md:border-dashed md:border-[#ffd54a] md:px-5 md:pt-4 md:pb-[22px]">
            <h2 className={cn(LILITA, "text-[23px] max-md:hidden")}>
              Tu préfères la tienne ?
            </h2>
            <Link
              data-press="open"
              href={`/games/${gameId}/prepare?mode=online`}
              className={cn(
                BUTTON,
                BUTTON_YELLOW,
                "min-h-14 rounded-[15px] text-[23px] shadow-[0_5px_0_#b87c00] md:mx-auto md:mt-3 md:w-[270px]",
              )}
            >
              Ouvrir ma table
            </Link>
          </section>
        </div>
      </div>

      {takeOver && (
        <AskCard
          onAsk={() => {
            setTakeOver(null);
            onAsk(takeOver);
          }}
          onClose={() => setTakeOver(null)}
        />
      )}
      {paying && payingEntry && (
        <PayCard
          gameTitle={tableTitle(gameId, paying.metadata?.variant)}
          hostName={paying.metadata?.hostName || "L’hôte"}
          players={paying.metadata?.targetPlayers ?? 2}
          stake={payingEntry}
          rakeBps={paying.metadata?.rakeBps ?? 0}
          onPay={() => {
            setPaying(null);
            onAsk(paying.roomId, termsOf(payingEntry));
          }}
          onClose={() => setPaying(null)}
          onFree={() => {
            setPaying(null);
            setFilter("free");
          }}
        />
      )}
    </div>
  );
}

const ACTION = cn(
  "flex min-h-11 flex-1 cursor-pointer items-center justify-center rounded-[13px] px-3 whitespace-nowrap",
  "outline-[#5b3fd0] transition-transform focus-visible:outline-3 focus-visible:outline-offset-2 active:translate-y-0.5 motion-reduce:transition-none",
);
const MAUVE = "bg-[#ece7f7] text-[15px] font-bold shadow-[0_4px_0_#c9c0e0]";
const YELLOW = cn(BUTTON_YELLOW, LILITA, "text-[17px] shadow-[0_4px_0_#b87c00]");

function Table({
  room,
  paidOpen,
  onAsk,
  onTakeOver,
  onWatch,
}: {
  room: RoomListing;
  paidOpen: boolean;
  onAsk: () => void;
  onTakeOver: () => void;
  onWatch: () => void;
}) {
  const { metadata } = room;
  const seated = metadata?.players ?? 0;
  const seats = metadata?.targetPlayers ?? metadata?.maxPlayers ?? seated;
  const spectators = metadata?.spectators ?? 0;
  const free = freeSeats(room);
  const left = metadata ? seatsToTakeOver(metadata) : 0;
  const host = metadata?.hostName;
  const name = host
    ? `Table ${ofName(host)}`
    : `Table ${room.roomId.slice(0, 4).toUpperCase()}`;
  const entry = paidOpen ? entryOf(room) : null;
  const waiting = free !== null;
  const rules = variantName(metadata?.gameId ?? "", metadata?.variant);

  return (
    <li
      aria-label={name}
      className={cn(
        CARD,
        "flex flex-wrap items-center gap-x-3 p-3.5 md:min-h-[88px] md:flex-nowrap md:gap-x-4 md:py-3 md:pr-5 md:pl-4",
      )}
    >
      <Face src={metadata?.hostAvatar || null} className="size-11 shrink-0 md:size-[52px]" />
      <div className="min-w-32 flex-1 md:min-w-0">
        <h2 className="line-clamp-2 text-base leading-tight font-bold wrap-anywhere md:text-lg">
          {name}
        </h2>
        {rules && <p className="text-[14.5px] font-bold text-[#5b3fd0]">{rules}</p>}
        <p className="text-[13.5px] text-[#6b6380] md:text-[14.5px]">
          {seated} {seated > 1 ? "joueurs" : "joueur"} sur {seats}
          {left > 0 && `, ${left > 1 ? `${left} places à reprendre` : "1 place à reprendre"}`}
          {spectators > 0 && (
            <span className="ml-2 inline-flex items-center gap-1 align-middle">
              <Eye aria-hidden strokeWidth={2.4} className="size-4" />
              {spectators}
              <span className="sr-only">
                {spectators > 1 ? " personnes regardent" : " personne regarde"}
              </span>
            </span>
          )}
        </p>
      </div>

      {entry ? (
        <p className="ml-auto text-right max-md:mt-1.5">
          <span className="inline-flex min-h-7 items-center gap-1.5 rounded-full bg-[#fff0bf] py-0.5 pr-2.5 pl-2 text-sm font-bold whitespace-nowrap text-[#6e4a00] md:min-h-8 md:text-[15px]">
            <Coin className="w-[17px]" />
            Entrée {whole(entry.amount)}
          </span>
          <small className="mt-0.5 block text-[13px] font-bold text-[#0a7540] md:text-sm">
            {gainsOf(entry, seats, metadata?.rakeBps ?? 0).map(whole).join(" / ")} à gagner
          </small>
        </p>
      ) : (
        paidOpen && (
          <p className="rounded-full bg-[#dff5e8] px-3 py-1 text-sm font-bold text-[#0a7540] md:text-[15px]">
            Gratuite
          </p>
        )
      )}

      <div className="mt-3 mb-1 flex w-full items-center gap-3 md:my-0 md:w-auto md:shrink-0 md:pb-1">
        {!waiting && (
          <span className="text-sm font-bold text-[#a92318]">
            {PHASE_TEXT[phaseOf(room)] ?? "Complète"}
          </span>
        )}
        {waiting && (
          <button
            type="button"
            data-press={`play:${room.roomId}`}
            onClick={onAsk}
            className={cn(ACTION, YELLOW, "md:order-2 md:min-w-[172px]")}
          >
            {entry ? `Jouer pour ${whole(entry.amount)}` : "Demander à jouer"}
          </button>
        )}
        {left > 0 && (
          <button
            type="button"
            onClick={onTakeOver}
            className={cn(ACTION, YELLOW, "md:order-2")}
          >
            Reprendre une place
          </button>
        )}
        <button
          type="button"
          data-press={`watch:${room.roomId}`}
          onClick={onWatch}
          className={cn(ACTION, MAUVE, (waiting || left > 0) && "flex-none", "md:min-w-[104px]")}
        >
          Regarder
        </button>
      </div>
    </li>
  );
}
