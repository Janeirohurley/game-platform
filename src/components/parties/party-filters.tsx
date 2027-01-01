"use client";

import { useId, type ReactNode } from "react";
import Link from "next/link";
import { ChevronDown } from "lucide-react";

import { Coin } from "@/components/coins";
import { FOCUS_CARD } from "@/components/profile/profile-shared";
import { gameName, getGameBySlug, onlineGames } from "@/lib/games/registry";
import { countWith, type FilterKey, type Filters, type Party } from "@/lib/parties/parties";
import { PRICE_RANGES, TIME_RANGES, type Range } from "@/lib/parties/ranges";
import { countryName } from "@/lib/profile/places";
import { useLiveRooms } from "@/lib/realtime/live-rooms";
import { cn } from "cn";

import { gamePicture } from "./party-card";

const LEGEND = "mb-1.5 text-[13.5px] font-bold text-[#6b6380]";
const RING =
  "has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-[#5b3fd0]";

/** The words of an active choice, without its count. */
export function choiceLabel(key: FilterKey, value: string): string {
  const range = (ranges: readonly Range[]) => ranges.find(({ id }) => id === value)?.label ?? value;
  if (key === "voir") return value === "rejoindre" ? "À rejoindre" : "À regarder";
  if (key === "jeu") {
    const game = getGameBySlug(value);
    return game ? gameName(game) : value;
  }
  if (key === "monnaie") {
    return { gratuit: "Gratuites", points: "Points" }[value] ?? value;
  }
  if (key === "prix") return range(PRICE_RANGES);
  return key === "temps" ? range(TIME_RANGES) : countryName(value);
}

export function PartyFilters({
  parties,
  filters,
  now,
  points,
  country,
  signedIn,
  onChange,
}: {
  parties: readonly Party[];
  filters: Filters;
  now: number;
  /** Points can be played for; else the whole block is hidden. */
  points: boolean;
  /** Of the viewer, empty without one. */
  country: string;
  signedIn: boolean;
  onChange: <K extends FilterKey>(key: K, value: Filters[K]) => void;
}) {
  // The column and the window from below may both be in the page.
  const group = useId();
  const { closedGames } = useLiveRooms();
  const radio = <K extends FilterKey>(key: K, value: Filters[K]) => (
    <input
      type="radio"
      name={`${group}-${key}`}
      checked={filters[key] === value}
      onChange={() => onChange(key, value)}
      className="absolute inset-0 cursor-pointer opacity-0"
    />
  );
  const line = <K extends FilterKey>(key: K, value: Filters[K], text: ReactNode, picture?: ReactNode) => {
    const count = countWith(parties, filters, now, key, value);
    return (
      <label
        key={value}
        className={cn(
          "relative mr-1.5 mb-[7px] inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-xl border-2 border-[#d5cde8] bg-white py-1 pr-3 pl-2.5 align-top text-[14.5px] leading-[1.15] font-semibold hover:border-[#5b3fd0]",
          "has-checked:border-[#b87c00] has-checked:bg-[#ffd54a] has-checked:[&_small]:text-[#6e4a00]",
          "min-[1200px]:m-0 min-[1200px]:flex min-[1200px]:min-h-[38px] min-[1200px]:border-transparent min-[1200px]:py-[3px] min-[1200px]:pl-2 min-[1200px]:text-[15.5px] min-[1200px]:not-has-checked:bg-transparent",
          RING,
        )}
      >
        {radio(key, value)}
        {picture}
        <span className="min-[1200px]:flex-1">{text}</span>
        <small className="text-[13px] font-semibold text-[#6b6380]">
          {count}
          <span className="sr-only">{count > 1 ? " parties" : " partie"}</span>
        </small>
      </label>
    );
  };
  const chips = (key: "prix" | "temps", ranges: readonly Range[]) => (
    <div className="flex flex-wrap gap-[7px]">
      {[{ id: "", label: "Tous" }, ...ranges].map(({ id, label }) => (
        <label
          key={id}
          className={cn(
            "relative flex h-[38px] cursor-pointer items-center rounded-xl border-2 border-[#d5cde8] bg-white px-3 text-sm font-semibold whitespace-nowrap hover:border-[#5b3fd0] has-checked:border-[#b87c00] has-checked:bg-[#ffd54a] min-[1200px]:h-[34px] min-[1200px]:px-2.5 min-[1200px]:text-[13.5px]",
            RING,
          )}
        >
          {radio(key, id)}
          {label}
          <span className="sr-only">
            {`, ${countWith(parties, filters, now, key, id)} parties`}
          </span>
        </label>
      ))}
    </div>
  );
  const small = (name: string, note: string) => (
    <>
      {name}
      <small className="block text-[12.5px] font-medium text-[#6b6380]">{note}</small>
    </>
  );

  const live = [...new Set([filters.pays, ...parties.map((party) => party.country)])].filter(Boolean);
  const countries = live.sort(
    (a, b) =>
      Number(b === country) - Number(a === country) ||
      countryName(a).localeCompare(countryName(b), "fr"),
  );

  return (
    <div className="text-[#14102b] [&_fieldset]:mt-3.5 [&_fieldset]:min-w-0">
      <fieldset>
        <legend className={LEGEND}>Jeu</legend>
        {line("jeu", "", "Tous les jeux")}
        {onlineGames(closedGames).map((game) => line("jeu", game.slug, gameName(game), gamePicture(game.id, "w-[26px]")))}
      </fieldset>

      {points && (
        <fieldset>
          <legend className={LEGEND}>Monnaie</legend>
          {line("monnaie", "", "Toutes")}
          {line("monnaie", "gratuit", "Gratuites")}
          {line("monnaie", "points", small("Points", "Valent de l’argent"), <Coin className="w-[26px]" />)}
        </fieldset>
      )}

      {filters.monnaie === "points" && (
        <fieldset>
          <legend className={LEGEND}>Prix d’entrée</legend>
          {chips("prix", PRICE_RANGES)}
        </fieldset>
      )}

      <fieldset>
        <legend className={LEGEND}>Pays de l’hôte</legend>
        <span className="relative flex h-11 items-center rounded-xl border-2 border-[#d5cde8] bg-white focus-within:border-[#5b3fd0]">
          <select
            aria-label="Pays de l’hôte"
            value={filters.pays}
            onChange={(event) => onChange("pays", event.target.value)}
            className="size-full cursor-pointer appearance-none truncate bg-transparent pr-[38px] pl-[13px] font-semibold outline-none"
          >
            <option value="">Tous les pays</option>
            {countries.map((code) => (
              <option key={code} value={code}>
                {countryName(code)}
              </option>
            ))}
          </select>
          <ChevronDown aria-hidden strokeWidth={2.4} className="pointer-events-none absolute right-2.5 size-5" />
        </span>
        {signedIn && !country && (
          <Link
            href="/profile"
            className={cn("mt-1.5 inline-block rounded text-[13.5px] font-bold text-[#5b3fd0] hover:underline", FOCUS_CARD)}
          >
            Ajoute ton pays dans ton profil
          </Link>
        )}
      </fieldset>

      <fieldset>
        <legend className={LEGEND}>Temps écoulé</legend>
        {chips("temps", TIME_RANGES)}
      </fieldset>
    </div>
  );
}
