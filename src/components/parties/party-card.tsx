"use client";

import type { ReactNode } from "react";
import { Clock, Eye, MapPin } from "lucide-react";

import { BUTTON, BUTTON_YELLOW } from "@/components/arcade-styles";
import { Coin } from "@/components/coins";
import { GAME_PICTURES } from "@/components/profile/profile-shared";
import { money as amountText, ofName, whole } from "@/lib/games/paid";
import { tableTitle } from "@/lib/games/registry";
import type { Party } from "@/lib/parties/parties";
import { elapsedText, hourText } from "@/lib/parties/times";
import { useServerNow } from "@/lib/parties/use-now";
import type { PartyViewer } from "@/lib/parties/viewer";
import { countryName } from "@/lib/profile/places";
import { readMoney } from "@/lib/wallet/rates";
import { cn } from "cn";

export const LILITA = "font-(family-name:--font-lilita)";
export const CARD = "bg-[#fffdf7] text-[#14102b] shadow-[0_10px_22px_#0b05248c]";
export const MAUVE =
  "flex cursor-pointer items-center justify-center bg-[#ece7f7] font-bold text-[#14102b] shadow-[0_4px_0_#c9c0e0] transition-transform active:translate-y-1 motion-reduce:transition-none";
export const INK = "outline-[#5b3fd0] focus-visible:outline-3 focus-visible:outline-offset-2";

/** Two cards a line on a tablet, one line per match on a computer. */
export const PARTY_LIST = "grid gap-3 md:grid-cols-2 md:gap-3.5 lg:grid-cols-1 lg:gap-3";

export const gamePicture = (gameId: string, className: string) =>
  GAME_PICTURES[gameId] && (
    // eslint-disable-next-line @next/next/no-img-element -- a small drawing, already light
    <img src={GAME_PICTURES[gameId]} alt="" className={className} />
  );

/** The colours of the drawings, then start again. */
const PAWNS = ["jaune", "rouge", "bleu", "vert"];

export const Pawn = ({ index, className }: { index: number; className?: string }) => (
  // eslint-disable-next-line @next/next/no-img-element -- a small drawing, already light
  <img src={`/pieces/pion-${PAWNS[index % PAWNS.length]}.svg`} alt="" className={cn("shrink-0", className)} />
);

function Places({ party }: { party: Party }) {
  const { players, targetPlayers, spectators } = party.room.metadata!;
  const seats = Math.max(players, targetPlayers);
  // Ten seats at a Tetris table: smaller pawns, on two lines.
  const many = seats > 4;
  return (
    <div className="flex-1 lg:w-28 lg:flex-none">
      <span aria-hidden className="flex min-h-[26px] flex-wrap items-end gap-[3px]">
        {Array.from({ length: seats }, (_, index) =>
          index < players ? (
            <Pawn key={index} index={index} className={many ? "h-[17px]" : "h-[25px]"} />
          ) : (
            <i
              key={index}
              className={cn(
                "mb-0.5 rounded-full border-2 border-dashed border-[#b3a9cf]",
                many ? "size-3" : "mx-px size-[17px]",
              )}
            />
          ),
        )}
      </span>
      <small className="mt-0.5 flex items-center gap-2.5 text-[13px] font-semibold whitespace-nowrap text-[#6b6380] lg:flex-wrap lg:gap-y-0">
        {party.left > 0
          ? `${party.left} place${party.left > 1 ? "s" : ""} à reprendre`
          : `${players} sur ${targetPlayers}`}
        {spectators > 0 && (
          <span className="flex items-center gap-1">
            <Eye aria-hidden strokeWidth={2.4} className="size-[15px]" />
            {spectators}
            <span className="sr-only">{spectators > 1 ? " regardent" : " regarde"}</span>
          </span>
        )}
      </small>
    </div>
  );
}

/** Its own clock: the rest of the page does not move every second. */
function Time({ party, offset }: { party: Party; offset: number }) {
  const now = useServerNow(offset);
  const { started, group, since } = party;
  if (since === 0) return null;
  const ready = !started && group === "regarder";
  return (
    <div className="text-right leading-[1.2] lg:w-[120px] lg:flex-none lg:text-left">
      <span
        className={cn(
          "flex items-center justify-end gap-1 text-[13px] font-bold whitespace-nowrap lg:justify-start",
          started ? "text-[#a92318]" : "text-[#0a7540]",
        )}
      >
        <Clock aria-hidden strokeWidth={2.4} className="size-[15px]" />
        {ready ? "Va commencer" : started ? "Joue depuis" : "Attend depuis"}
      </span>
      <strong className="block text-[17px] font-bold tabular-nums lg:text-[19px]">
        {ready ? "tout de suite" : elapsedText(now - since, started)}
      </strong>
      <small className="block text-[12.5px] text-[#6b6380]">
        {started ? "Commencée" : "Ouverte"} {hourText(since, now)}
      </small>
    </div>
  );
}

const PRICE =
  "inline-flex h-7 items-center gap-1.5 rounded-full pr-[11px] pl-[7px] text-sm font-bold whitespace-nowrap lg:h-[30px] lg:text-[15px]";

function Price({ party, worth }: { party: Party; worth: PartyViewer["worth"] }) {
  const { money, price, gains } = party;
  if (money === null) return null;
  if (money === "gratuit") {
    return <span className={cn(PRICE, "bg-[#dff5e8] px-3 text-[#0a7540]")}>Gratuite</span>;
  }
  // With a shared pot, the whole of it: its parts are on the line above.
  const value =
    worth ? readMoney(worth.minorPerPoint * gains.reduce((a, b) => a + b, 0), worth.currency, worth.view) : null;
  return (
    <>
      <span className={cn(PRICE, "bg-[#fff0bf] text-[#6e4a00]")}>
        <Coin className="w-[17px]" />
        {amountText(price)}
      </span>
      <small className="mt-0.5 block text-[13px] font-bold text-[#0a7540]">
        {gains.map(whole).join(" / ")} à gagner
      </small>
      {value && <small className="block text-[12.5px] text-[#6b6380]">soit {value}</small>}
    </>
  );
}

const ACTION = "min-h-[42px] min-w-0 flex-1 rounded-[13px] px-2.5 whitespace-nowrap lg:w-full lg:flex-none";

export function PartyCard({
  party,
  offset,
  viewer,
  showMoney,
  onPlay,
  onWatch,
}: {
  party: Party;
  /** Clock of the server minus the clock of this device. */
  offset: number;
  viewer: PartyViewer;
  /** No price at all while the paid matches are closed. */
  showMoney: boolean;
  onPlay: () => void;
  onWatch: () => void;
}) {
  const { game, group, left, price, country, room } = party;
  const name = tableTitle(game.id, room.metadata?.variant);
  const host = room.metadata?.hostName;
  const table = host ? `Table ${ofName(host)}` : `Table ${room.roomId.slice(0, 4).toUpperCase()}`;
  const label = `${name}, ${table}`;
  const joinable = group === "rejoindre";
  return (
    <li
      aria-label={label}
      className={cn(
        CARD,
        "flex min-w-0 flex-wrap content-between items-center gap-x-3 gap-y-2.5 rounded-[20px] p-3.5 max-[359px]:p-3",
        "lg:min-h-[100px] lg:flex-nowrap lg:gap-3.5 lg:py-3 lg:pr-[18px] lg:pl-3.5",
      )}
    >
      {gamePicture(game.id, "w-[54px] shrink-0 max-[359px]:w-11 lg:w-[62px]")}
      <div className="min-w-0 flex-1 leading-[1.25]">
        <h3 className={cn(LILITA, "text-xl leading-[1.15] lg:text-[22px]")}>{name}</h3>
        <p className="truncate text-[14.5px] font-semibold" title={table}>
          {table}
        </p>
        <p className="flex min-w-0 items-center gap-1 text-[13px] text-[#6b6380]">
          {country && <MapPin aria-hidden strokeWidth={2.4} className="size-[15px] shrink-0" />}
          <span className="truncate">{country ? countryName(country) : "Pays non indiqué"}</span>
        </p>
      </div>
      <div className="order-2 flex w-full items-center justify-between gap-3 lg:order-none lg:w-[246px] lg:flex-none lg:gap-3.5">
        <Places party={party} />
        <Time party={party} offset={offset} />
      </div>
      {showMoney && (
        <div className="order-1 max-w-[60%] text-right leading-[1.25] lg:order-none lg:w-[136px] lg:max-w-none lg:flex-none">
          <Price party={party} worth={viewer.worth} />
        </div>
      )}
      <div className="order-3 mb-1 flex w-full gap-2.5 lg:order-none lg:w-[164px] lg:flex-none lg:flex-col lg:gap-[11px]">
        {joinable && (
          <button
            type="button"
            onClick={onPlay}
            className={cn(BUTTON, BUTTON_YELLOW, ACTION, INK, "cursor-pointer text-[17px] shadow-[0_5px_0_#b87c00]")}
          >
            {left > 0 ? "Prendre la place" : price > 0 ? `Jouer pour ${whole(price)}` : "Demander à jouer"}
            <span className="sr-only"> : {label}</span>
          </button>
        )}
        {(!joinable || left > 0) && (
          <button type="button" onClick={onWatch} className={cn(MAUVE, ACTION, INK, "text-[15px]")}>
            <Eye aria-hidden strokeWidth={2.4} className="mr-1.5 size-5" />
            Regarder
            <span className="sr-only"> : {label}</span>
          </button>
        )}
      </div>
    </li>
  );
}

/** What is empty, broken or finished, on the same card everywhere. */
export const Panel = ({ children, className }: { children: ReactNode; className?: string }) => (
  <section
    className={cn(
      CARD,
      "mt-[18px] rounded-[24px] px-5 pt-[26px] pb-7 text-center md:rounded-[28px] md:px-10 md:pt-9 md:pb-[38px]",
      className,
    )}
  >
    {children}
  </section>
);
