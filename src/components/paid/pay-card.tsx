"use client";

import { Check, X } from "lucide-react";

import { Coin } from "@/components/coins";
import { CardButton, CardLink, FrameCard } from "@/components/game-frame/frame-card";
import { useBalance } from "@/components/stakes";
import {
  gainsOf,
  money,
  ofName,
  rakeText,
  whole,
  type PaidStake,
} from "@/lib/games/paid";
import { siteShare } from "@/lib/games/paid-share";
import { splitText } from "@/lib/games/stake";
import { cn } from "cn";

export const PAID_CARD = "max-w-[460px] lg:px-10 lg:py-8";

/** Two columns, one line each. */
export function Lines({ rows }: { rows: [name: string, value: string, strong?: boolean][] }) {
  return (
    <dl className="mt-3.5 divide-y divide-[#efeaf7] text-left text-[15px] lg:text-[16.5px]">
      {rows.map(([name, value, strong]) => (
        <div key={name} className="flex flex-wrap items-center justify-between gap-x-3 py-[7px]">
          <dt>{name}</dt>
          <dd
            className={cn(
              "ml-auto text-right font-bold",
              strong ? "text-lg text-[#0a7540]" : "text-[#14102b]",
            )}
          >
            {value}
          </dd>
        </div>
      ))}
    </dl>
  );
}

/**
 * Before asking for a seat at a paid table: the price, what there is to win
 * and the rules. Nothing leaves the balance here, the host answers first.
 */
export function PayCard({
  gameTitle,
  hostName,
  players,
  stake,
  rakeBps,
  onPay,
  onClose,
  onFree,
}: {
  gameTitle: string;
  hostName: string;
  players: number;
  stake: PaidStake;
  rakeBps: number;
  onPay: () => void;
  onClose: () => void;
  /** Shows the free tables. */
  onFree: () => void;
}) {
  const { amount, split } = stake;
  const { balance, error } = useBalance();

  if (balance !== null && balance < amount) {
    return (
      <FrameCard
        key="short"
        className={PAID_CARD}
        title="Il te manque des points"
        onClose={onClose}
        actions={
          <>
            <CardLink main href="/wallet?tab=buy">
              Acheter des points
            </CardLink>
            <CardButton tone="mauve" onClick={onFree}>
              Voir les tables gratuites
            </CardButton>
          </>
        }
      >
        <p className="wrap-anywhere">
          La table {ofName(hostName)} coûte {money(amount)}.
        </p>
        <div aria-hidden className="mt-4 h-3.5 overflow-hidden rounded-full bg-[#ece7f7]">
          <div
            className="h-full rounded-full bg-[#f6b71c]"
            style={{ width: `${(balance / amount) * 100}%` }}
          />
        </div>
        <Lines
          rows={[
            ["Ton solde", whole(balance)],
            ["Il te manque", money(amount - balance), true],
          ]}
        />
        {error && (
          <p role="alert" className="mt-2 font-semibold text-[#a92318]">
            {error}
          </p>
        )}
      </FrameCard>
    );
  }

  const gains = gainsOf(stake, players, rakeBps);
  return (
    <FrameCard
      key="pay"
      className={PAID_CARD}
      title={<span className="wrap-anywhere">Rejoindre {hostName} ?</span>}
      onClose={onClose}
      actions={
        <>
          <CardButton main disabled={balance === null} onClick={onPay}>
            Payer {money(amount)}
          </CardButton>
          <CardButton tone="mauve" onClick={onClose}>
            Annuler
          </CardButton>
        </>
      }
    >
      <p>
        {gameTitle}, {players} joueurs. {splitText(split)}.
      </p>
      <p
        className="mt-3.5 flex flex-wrap items-center justify-center gap-x-2.5 rounded-[18px] bg-[#fff0bf] p-3 text-[#6e4a00]"
      >
        <Coin className="w-[42px]" />
        <strong
          className={cn(
            "font-(family-name:--font-lilita) leading-none font-normal text-[#14102b]",
            amount > 9_999 ? "text-[38px]" : "text-[48px]",
          )}
        >
          {whole(amount)}
        </strong>
        <span className="text-left text-sm leading-tight font-semibold">
          {amount > 1 ? "points" : "point"}
          <br />
          pour entrer
        </span>
      </p>
      <Lines
        rows={[
          [
            `À gagner à ${players} joueurs`,
            gains.length > 1
              ? `${gains.map(whole).join(" / ")} points`
              : money(gains[0]),
            true,
          ],
          ...(rakeBps > 0
            ? [
                [
                  `Part du site (${rakeText(rakeBps)} %)`,
                  whole(siteShare(amount * players, rakeBps)),
                ] as [string, string],
              ]
            : []),
          ["Ton solde", balance === null ? "…" : whole(balance)],
          ["Après l’entrée", balance === null ? "…" : whole(balance - amount)],
        ]}
      />
      {error && (
        <p role="alert" className="mt-2 font-semibold text-[#a92318]">
          {error} Réessaie plus tard.
        </p>
      )}
      <ul className="mt-3 text-left text-sm font-semibold text-[#14102b] lg:text-[15px]">
        {[
          [`Tes points partent quand ${hostName} t’accepte.`, true],
          ["Ils reviennent si tu pars avant le début.", true],
          ["Ils sont perdus si tu quittes en pleine partie.", false],
        ].map(([text, good]) => (
          <li key={String(text)} className="flex items-center gap-2.5 py-1 leading-tight">
            <span
              aria-hidden
              className={cn(
                "grid size-5 shrink-0 place-items-center rounded-full text-white",
                good ? "bg-[#12a35a]" : "bg-[#e23a2b]",
              )}
            >
              {good ? <Check strokeWidth={4} className="size-3" /> : <X strokeWidth={4} className="size-3" />}
            </span>
            <span className="min-w-0 wrap-anywhere">{text}</span>
          </li>
        ))}
      </ul>
    </FrameCard>
  );
}
