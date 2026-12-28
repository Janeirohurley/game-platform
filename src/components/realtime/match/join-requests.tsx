"use client";

import { FOCUS } from "@/components/arcade-styles";
import type { LobbyPendingRequestView } from "@/lib/realtime/types";
import { cn } from "cn";

/** More would push the board away; the next ones show up as these leave. */
const SHOWN = 2;

const BUTTON = cn(
  FOCUS,
  "min-h-11 cursor-pointer rounded-xl px-3 font-bold disabled:cursor-default disabled:opacity-50 outline-[#5b3fd0] focus-visible:outline-[#5b3fd0] focus-visible:outline-offset-1",
);

/** « Aline veut jouer »: in the announcement zone of the host. */
export function JoinRequests({
  requests,
  full,
  onAnswer,
}: {
  requests: LobbyPendingRequestView[];
  full: boolean;
  onAnswer: (request: LobbyPendingRequestView, accepted: boolean) => void;
}) {
  const waiting = [...requests].sort((a, b) => a.requestedAt - b.requestedAt);
  if (waiting.length === 0) return null;
  const more = waiting.length - SHOWN;

  return (
    <ul
      aria-label="Demandes pour jouer"
      className="pointer-events-auto flex w-full max-w-[460px] flex-col gap-1.5"
    >
      {waiting.slice(0, SHOWN).map((request) => (
        <li
          key={request.userId}
          className="flex items-center gap-2 rounded-2xl bg-[#fffdf7] p-1.5 pl-4 text-[#14102b] shadow-[0_3px_10px_#14102b66]"
        >
          <p className="min-w-0 flex-1 text-left leading-tight">
            <span className="block truncate font-bold" title={request.name}>
              {request.name}
            </span>
            <span className="text-sm">
              {full ? "veut jouer, mais la table est pleine" : "veut jouer"}
            </span>
          </p>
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
