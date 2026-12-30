"use client";

import { FOCUS } from "@/components/arcade-styles";
import type { LobbyPendingRequestView } from "@/lib/realtime/types";
import { cn } from "cn";

const BUTTON = cn(
  FOCUS,
  "min-h-11 grow cursor-pointer rounded-xl px-2 font-bold disabled:cursor-default disabled:opacity-50 outline-[#5b3fd0] focus-visible:outline-[#5b3fd0] focus-visible:outline-offset-1",
);

/** « Aline veut jouer »: in the announcement zone of the host. */
export function JoinRequests({
  requests,
  shown,
  full,
  onAnswer,
}: {
  requests: LobbyPendingRequestView[];
  /** More would push the board away; the next ones show up as these leave. */
  shown: number;
  full: boolean;
  onAnswer: (request: LobbyPendingRequestView, accepted: boolean) => void;
}) {
  const waiting = [...requests].sort((a, b) => a.requestedAt - b.requestedAt);
  if (waiting.length === 0) return null;
  const more = waiting.length - shown;

  return (
    <ul
      aria-label="Demandes pour jouer"
      className="pointer-events-auto flex w-full max-w-[460px] flex-col gap-1.5"
    >
      {waiting.slice(0, shown).map((request) => (
        <li
          key={request.userId}
          className="flex flex-wrap items-center gap-2 rounded-2xl bg-[#fffdf7] p-1.5 pl-4 text-[#14102b] shadow-[0_3px_10px_#14102b66]"
        >
          <p className="min-w-0 grow-[99] basis-20 text-left leading-tight">
            <span className="block truncate font-bold" title={request.name}>
              {request.name}
            </span>
            <span className="text-sm">
              {full ? "veut jouer, mais la table est pleine" : "veut jouer"}
            </span>
          </p>
          {/* Under the name when the card is narrow (side column on a desktop). */}
          <div className="flex grow flex-wrap gap-2">
            <button
              type="button"
              disabled={!request.requestId}
              onClick={() => onAnswer(request, false)}
              className={cn(BUTTON, "border-2 border-[#d8d2e6] bg-white")}
            >
              Refuser
            </button>
            <button
              type="button"
              disabled={full || !request.requestId}
              onClick={() => onAnswer(request, true)}
              className={cn(BUTTON, "bg-[#ffd54a]")}
            >
              Accepter
            </button>
          </div>
        </li>
      ))}
      {more > 0 && (
        <li className="text-sm font-semibold">
          {more > 1 ? `Et ${more} autres attendent` : "Et 1 autre attend"}
        </li>
      )}
    </ul>
  );
}
