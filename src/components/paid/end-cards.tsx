"use client";

import { useEffect, useState } from "react";
import { RotateCw } from "lucide-react";

import { Coin } from "@/components/coins";
import { CardButton, CardLink, FrameCard } from "@/components/game-frame/frame-card";
import { Face } from "@/components/profile/profile-shared";
import { useBalance } from "@/components/stakes";
import { money, whole, type PaidStake } from "@/lib/games/paid";
import { cn } from "cn";

import { Lines, PAID_CARD } from "./pay-card";

export interface EndPlayer {
  userId: string;
  name: string;
  avatarUrl: string;
  /** 0 when the game has no ranking, or when they left. */
  place: number;
}

const POINTS = "/wallet?tab=history";

const SeePoints = ({ onClick }: { onClick?: () => void }) => (
  <CardLink tone="link" href={POINTS} onClick={onClick}>
    Voir mes points
  </CardLink>
);

/** The end of a paid match, once the server has paid it. */
export function PaidEndCard({
  stake,
  title,
  image,
  text,
  payouts,
  players,
  viewerUserId,
  report,
  onReplay,
  onTables,
  onStay,
}: {
  stake: PaidStake;
  /** The result, said by the game. */
  title: string;
  /** The piece of the winner. */
  image?: React.ReactNode;
  text: React.ReactNode;
  payouts: Record<string, number>;
  /** Everyone who paid, those who left too. */
  players: EndPlayer[];
  viewerUserId: string;
  /** The link to report a player. */
  report?: React.ReactNode;
  onReplay: () => void;
  onTables: () => void;
  onStay: () => void;
}) {
  const { amount } = stake;
  const paid = Object.keys(payouts).length > 0;
  const played = players.some(({ userId }) => userId === viewerUserId);
  const mine = payouts[viewerUserId] ?? 0;
  const { balance } = useBalance(paid && played);
  const slow = useSlow(!paid);

  const ranked = [...players].sort(
    (a, b) =>
      (payouts[b.userId] ?? 0) - (payouts[a.userId] ?? 0) ||
      (a.place || 99) - (b.place || 99),
  );
  const winners = ranked.filter(({ userId }) => payouts[userId]);
  const actions = (
    <>
      <CardButton main onClick={played ? onReplay : onTables}>
        {played ? `Rejouer pour ${money(amount)}` : "Voir les tables"}
      </CardButton>
      {played && (
        <CardButton tone="mauve" onClick={onTables}>
          Voir les tables
        </CardButton>
      )}
      <div className="flex flex-wrap justify-center gap-x-4">
        {played && <SeePoints />}
        <CardButton tone="link" onClick={onStay}>
          Rester pour parler
        </CardButton>
        {report}
      </div>
    </>
  );

  if (!paid) {
    return (
      <FrameCard className={PAID_CARD} image={image} title={title} onClose={onStay} actions={actions}>
        {text}
        <p role="status" className="mt-2">
          {slow
            ? "Le site met du temps à répondre. Les points arrivent tout seuls, tu peux partir."
            : "On compte les points…"}
        </p>
      </FrameCard>
    );
  }

  return (
    <FrameCard
      className={PAID_CARD}
      image={image}
      title={
        mine > 0 ? (
          <>
            <span className="mb-1.5 flex items-center justify-center gap-2.5 text-[54px] leading-none text-[#0a7540] motion-safe:animate-in motion-safe:zoom-in-75 motion-safe:fade-in">
              <Coin className="w-[46px]" />
              <span className={cn(mine > 999_999 && "text-[40px]")}>+{whole(mine)}</span>
            </span>
            Bien joué !
          </>
        ) : played ? (
          "Partie finie"
        ) : (
          title
        )
      }
      onClose={onStay}
      actions={actions}
    >
      <p aria-live="polite" className="wrap-anywhere">
        {mine === 0 && winners.length > 0 && (
          <>
            {winners.length === 1
              ? `${winners[0].name} gagne les ${money(payouts[winners[0].userId])}.`
              : `${winners.map(({ name }) => name).join(" et ")} gagnent la cagnotte.`}{" "}
          </>
        )}
        {played &&
          balance !== null &&
          (mine > 0
            ? `Ton solde passe de ${whole(balance - mine)} à ${money(balance)}.`
            : `Ton solde reste à ${whole(balance)}.`)}
      </p>
      <ol className="mt-3.5 text-left text-[#14102b]">
        {ranked.map(({ userId, name, avatarUrl }, index) => {
          const gain = payouts[userId] ?? 0;
          const me = userId === viewerUserId;
          return (
            <li
              key={userId}
              className={cn(
                "flex min-h-[46px] items-center gap-2.5 rounded-[13px] px-3",
                me && "bg-[#fff0bf]",
              )}
            >
              <b className="w-3.5 font-(family-name:--font-lilita) text-[19px] leading-none font-normal text-[#5b3fd0]">
                {index + 1}
              </b>
              <Face src={avatarUrl} className="size-8 shrink-0" />
              <span className="min-w-0 flex-1 truncate font-bold">{me ? "Toi" : name}</span>
              <strong className={cn(gain > 0 && "text-[#0a7540]")}>
                {gain > 0 ? `+${whole(gain)}` : 0}
              </strong>
            </li>
          );
        })}
      </ol>
    </FrameCard>
  );
}

function useSlow(waiting: boolean) {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (!waiting) return;
    const timer = setTimeout(() => setSlow(true), 10_000);
    return () => clearTimeout(timer);
  }, [waiting]);
  return slow;
}

const WHY: Record<string, string> = {
  outage: "Le site a eu une panne. La partie ne compte pas et chacun récupère son entrée.",
  abandoned: "Plus personne n’était connecté. La partie ne compte pas et chacun récupère son entrée.",
};

/** The entries went back: a draw, an outage, a closed table. */
export function PaidBackCard({
  stake,
  reason,
  received,
  report,
  onTables,
  onLeave,
  onStay,
}: {
  stake: PaidStake;
  /** « draw », « outage », « abandoned » or « closed ». */
  reason: string;
  /** What came back; more than the entry when someone left before a draw. */
  received: number;
  report?: React.ReactNode;
  onTables: () => void;
  onLeave?: () => void;
  onStay?: () => void;
}) {
  const { amount } = stake;
  const { balance } = useBalance();
  const back = `Tes ${money(received)} sont revenus`;

  return (
    <FrameCard
      className={PAID_CARD}
      title={
        <>
          <span
            aria-hidden
            className="mx-auto mb-3 grid size-16 place-items-center rounded-full bg-[#1f7fe0] text-white"
          >
            <RotateCw strokeWidth={2.4} className="size-8" />
          </span>
          {reason === "draw" ? "Partie nulle" : reason === "closed" ? "La table est fermée" : back}
        </>
      }
      onClose={onStay}
      actions={
        <>
          <CardButton main onClick={onTables}>
            Trouver une autre table
          </CardButton>
          <div className="flex flex-wrap justify-center gap-x-4">
            <SeePoints onClick={onLeave} />
            {onStay && (
              <CardButton tone="link" onClick={onStay}>
                Rester pour parler
              </CardButton>
            )}
            {report}
          </div>
        </>
      }
    >
      <p>
        {reason === "draw"
          ? `Chacun reprend ses ${money(amount)}.${received > amount ? " L’entrée du joueur parti est partagée." : ""}`
          : (WHY[reason] ?? `${back}.`)}
      </p>
      <Lines
        rows={[
          received > amount
            ? ["Ce que tu reçois", money(received)]
            : ["Rendu à chaque joueur", money(amount)],
          ["Ton solde", balance === null ? "…" : whole(balance), true],
        ]}
      />
    </FrameCard>
  );
}
