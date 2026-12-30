"use client";

import { useId } from "react";

import { Choices } from "@/components/choices";
import { Coin } from "@/components/coins";
import { INPUT, SplitPicker, type PointsWallet } from "@/components/stakes";
import {
  gainsOf,
  money,
  rakeText,
  whole,
  type PaidRules,
  type PaidStake,
} from "@/lib/games/paid";
import { siteShare } from "@/lib/games/paid-share";
import { formatMoney } from "@/lib/wallet/money";
import { cn } from "cn";

/** What is asked for: 0 when free, NaN when what was typed is no price. */
export interface AskedPrice {
  amount: number;
  /** The text of « Autre », null when a ready-made price is chosen. */
  typed: string | null;
  /** Something can be paid at this price. */
  allowed: boolean;
}

/** « Prix d’entrée », then who wins the pot. */
export function EntryPicker({
  rules,
  players,
  price,
  entry,
  wallet,
  bots,
  onPrice,
  onChange,
}: {
  rules: PaidRules;
  players: number;
  price: AskedPrice;
  /** The sharing, whatever the price is. */
  entry: PaidStake;
  wallet: PointsWallet;
  /** Robots can sit at the free tables of this game. */
  bots: boolean;
  onPrice: (amount: number, typed: string | null) => void;
  onChange: (entry: PaidStake) => void;
}) {
  const id = useId();
  const { amount, typed, allowed } = price;
  const short = allowed && wallet.balance !== null && wallet.balance < amount;
  const free = amount === 0 && typed === null;
  const wrong = !free && !allowed;

  return (
    <>
      <div>
        <Choices
          label="Prix d’entrée"
          tight
          values={[
            { value: 0, label: "Gratuit" },
            ...rules.quick.map((value) => ({ value, label: whole(value) })),
            { value: "own", label: "Autre" },
          ]}
          value={typed !== null ? "own" : amount}
          onChange={(value) =>
            value === "own"
              ? onPrice(amount, amount > 0 ? String(amount) : "")
              : onPrice(Number(value), null)
          }
        />
        {typed !== null && (
          <div className="relative mt-2">
            <input
              type="text"
              inputMode="numeric"
              autoComplete="off"
              maxLength={12}
              value={typed}
              aria-label="Prix d’entrée en points"
              aria-invalid={wrong}
              aria-describedby={`${id}-help`}
              onChange={({ target }) => onPrice(amount, target.value)}
              className={cn(INPUT, "h-12 pr-20 text-[17px] font-bold")}
            />
            <span
              aria-hidden
              className="pointer-events-none absolute inset-y-0 right-3.5 flex items-center text-sm text-[#6b6380]"
            >
              points
            </span>
          </div>
        )}
        <p
          id={`${id}-help`}
          className={cn(
            "mt-2 text-sm",
            wrong || short ? "font-semibold text-[#a92318]" : "text-[#6b6380]",
          )}
        >
          {free
            ? `Personne ne paie.${bots ? " Les robots peuvent jouer." : ""}`
            : wrong
              ? `Choisis entre ${whole(rules.min)} et ${money(rules.max)}.`
              : short
                ? `Il te manque ${money(amount - wallet.balance!)}.`
                : `${money(amount)} par joueur${
                    rules.buy
                      ? `, soit ${formatMoney(amount * rules.buy.minorPerPoint, rules.buy.currency).replaceAll("\u202f", "\u00a0")}`
                      : ""
                  }.`}
        </p>
      </div>

      {!free && (
        <SplitPicker
          // Another table size starts from what it can still share.
          key={players}
          label="Qui gagne les points ?"
          split={entry.split}
          players={players}
          oneLoser
          gains={allowed ? gainsOf({ ...entry, amount }, players, rules.rakeBps) : undefined}
          onChange={(split) => onChange({ ...entry, split })}
        />
      )}

      <div aria-live="polite">
        {!free && allowed && (
          <Count
            players={players}
            entry={{ ...entry, amount }}
            rakeBps={rules.rakeBps}
            balance={wallet.balance}
          />
        )}
      </div>
    </>
  );
}

/** The pot, the gains and the balance, while choosing. */
function Count({
  players,
  entry,
  rakeBps,
  balance,
}: {
  players: number;
  entry: PaidStake;
  rakeBps: number;
  balance: number | null;
}) {
  const { amount } = entry;
  const pot = amount * players;
  const gains = gainsOf(entry, players, rakeBps);
  const short = balance !== null && balance < amount;
  const row = "flex flex-wrap items-center justify-between gap-x-3 py-[3px]";
  const value = "ml-auto text-right font-bold text-[#14102b]";

  return (
    <div
      className="rounded-2xl bg-[#fff0bf] px-3.5 py-3 text-[14.5px] text-[#6e4a00] lg:px-[18px] lg:text-base"
    >
      <p className={row}>
        <span className="flex items-center gap-2 font-semibold">
          <Coin className="w-6 max-[359px]:hidden" />
          <span>
            Cagnotte à <b className="text-[#14102b]">{players}</b> joueurs
          </span>
        </span>
        <strong className="ml-auto font-(family-name:--font-lilita) text-[21px] leading-tight font-normal text-[#14102b] lg:text-[25px]">
          {money(pot)}
        </strong>
      </p>
      {rakeBps > 0 && (
        <p className={row}>
          <span>Part du site ({rakeText(rakeBps)} %)</span>
          <b className={value}>{whole(siteShare(pot, rakeBps))}</b>
        </p>
      )}
      <p className={row}>
        <span>{gains.length > 1 ? "Les premiers gagnent" : "Le premier gagne"}</span>
        <b className={value}>{gains.map(whole).join(" / ")}</b>
      </p>
      {balance !== null && (
        <p className={row}>
          <span>{short ? "Ton solde" : "Ton solde après l’entrée"}</span>
          <b className={value}>
            {short ? whole(balance) : `${whole(balance)} → ${whole(balance - amount)}`}
          </b>
        </p>
      )}
    </div>
  );
}
