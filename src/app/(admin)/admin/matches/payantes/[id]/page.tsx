import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { PaidMatches, PaidMatchState, paidView } from "@/components/admin/paid-matches";
import { PaidRefund } from "@/components/admin/paid-refund";
import { RouteModal } from "@/components/admin/route-modal";
import { BUTTON_MAUVE, count, gameLabel, ofName } from "@/components/admin/ui";
import { plural } from "@/components/profile/profile-shared";
import { points, signedPoints } from "@/components/wallet/wallet-shared";
import { formatDate, formatTime } from "@/lib/admin/format";
import { getPaidMatch } from "@/lib/admin/paid-queries";
import { requireAdminSession } from "@/lib/admin/session";
import type { RawParams } from "@/lib/admin/url-params";
import { cn } from "cn";

export const metadata: Metadata = {
  title: "Partie payante — Administration",
};

type Match = NonNullable<Awaited<ReturnType<typeof getPaidMatch>>>;
type Movement = Match["movements"][number];

const PLACES = ["", "premier", "deuxième", "troisième"];
const aboutOf = ({ metadata }: Movement) =>
  (metadata ?? {}) as { hostId?: string; reason?: string; place?: number; rakeMinor?: number };

const WHY_BACK: Record<string, string> = {
  closed: "table fermée",
  draw: "partie nulle",
  outage: "panne",
  abandoned: "plus personne n’était connecté",
  admin: "par un administrateur",
};

/** Seen from the pot: an entry comes in, a gain goes out. */
function lineOf(movement: Movement): [string, number] {
  const { type, name, amount } = movement;
  const { reason, place } = aboutOf(movement);
  if (type === "stake") return [`Entrée ${ofName(name)}`, amount];
  if (type === "refund") return [`Rendu à ${name}`, -amount];
  if (reason === "draw") return [`Part ${ofName(name)}, partie nulle`, -amount];
  return [`Gain ${ofName(name)}${place ? `, ${PLACES[place] ?? `${place}e`}` : ""}`, -amount];
}

function eventsOf({ movements, startedAt, settledAt, payoutError }: Match): { at: Date | null; text: string }[] {
  const opener = movements.find((movement) => movement.type === "stake");
  const events = movements.map((movement) => {
    const { type, name, amount, at } = movement;
    const { reason } = aboutOf(movement);
    const text =
      type === "stake"
        ? `${name} ${movement === opener ? "ouvre la table" : "entre"} et paie ${count(amount)}`
        : type === "payout"
          ? reason === "draw"
            ? `${name} reçoit ${points(amount)} d’un joueur parti`
            : `${name} gagne, ${points(amount)} versés`
          : reason === "left"
            ? `${name} part avant le début, ${count(amount)} rendus`
            : `${name} récupère ${count(amount)}, ${WHY_BACK[reason ?? ""] ?? "entrée rendue"}`;
    return { at, text };
  });
  if (startedAt) {
    // The movements of the end carry a later time than the start.
    const index = events.findIndex(({ at }) => at > startedAt);
    events.splice(index < 0 ? events.length : index, 0, { at: startedAt, text: "La partie commence" });
  }
  if (events.length === 0 && settledAt) events.push({ at: settledAt, text: "La table se ferme" });
  return payoutError ? [...events, { at: null, text: "Le versement a raté. Le site réessaie tout seul." }] : events;
}

/** One paid match, its movements and what happened, in a window over the list. */
export default async function AdminPaidMatchPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: RawParams;
}) {
  await requireAdminSession();
  const match = await getPaidMatch((await params).id);
  if (!match) notFound();

  const { href } = await paidView(searchParams);
  const rake = match.movements.reduce((sum, movement) => sum + (aboutOf(movement).rakeMinor ?? 0), 0);
  const due = match.state === "waiting" || match.state === "playing" ? match.pot : 0;
  const right = match.left === due;

  return (
    <>
      <PaidMatches searchParams={searchParams} />
      <RouteModal title={`Partie n° ${count(match.number)}`} closeHref={href()}>
        <p className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[15px] leading-6 text-[#6b6380]">
          {gameLabel(match.gameId)}, {plural(match.players, "joueur")}, {formatDate(match.createdAt)}
          <PaidMatchState state={match.state} />
        </p>

        <h3 className="mt-4 text-[15.5px] font-bold">D’où viennent les points, où ils vont</h3>
        <ul className="mt-2 divide-y-[1.2px] divide-[#dcd3f3] rounded-[14px] bg-[#f1edfb] px-3.5 text-[15px] leading-5 font-semibold [&>li]:flex [&>li]:justify-between [&>li]:gap-4 [&>li]:py-2">
          {match.movements.map((movement) => {
            const [label, value] = lineOf(movement);
            return (
              <li key={movement.id}>
                <span className="min-w-0 wrap-anywhere">{label}</span>
                <strong className="tabular-nums">{signedPoints(value)}</strong>
              </li>
            );
          })}
          <li>
            <span>Part du site{match.rakeBps > 0 && rake === 0 && (match.state === "waiting" || match.state === "playing") ? ", rien pour l’instant" : ""}</span>
            <strong className="tabular-nums">{rake > 0 ? signedPoints(-rake) : 0}</strong>
          </li>
          <li className={cn("font-bold", right ? "text-[#0a7540]" : "text-[#a92318]")}>
            <span>{right ? "Reste dans la cagnotte" : `Reste dans la cagnotte : il devrait rester ${count(due)}`}</span>
            <strong className="tabular-nums">{count(match.left)}</strong>
          </li>
        </ul>

        <h3 className="mt-4 text-[15.5px] font-bold">Ce qui s’est passé</h3>
        <ol className="mt-1.5 text-[15px] leading-5">
          {eventsOf(match).map(({ at, text }, index) => (
            <li key={index} className="flex gap-4 py-1.5">
              {at ? (
                <time dateTime={at.toISOString()} className="w-12 shrink-0 font-bold text-[#5b3fd0] tabular-nums">
                  {formatTime(at)}
                </time>
              ) : (
                <span className="w-12 shrink-0" />
              )}
              <span className="min-w-0 wrap-anywhere">{text}</span>
            </li>
          ))}
        </ol>

        {match.stuck && <PaidRefund id={match.id} amount={points(match.pot)} />}
        <Link href={`/admin/transactions?q=${match.id}`} className={cn(BUTTON_MAUVE, "mt-4 h-[46px] w-full text-base")}>
          Voir les mouvements
        </Link>
      </RouteModal>
    </>
  );
}
