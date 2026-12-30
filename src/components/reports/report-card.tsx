"use client";

import { useId, useRef, useState } from "react";

import { INK_FOCUS } from "@/components/choices";
import { CardButton, FrameCard } from "@/components/game-frame/frame-card";
import { reportPlayerAction } from "@/lib/reports/actions";
import { REPORT_REASONS, REPORT_TEXT_MAX, type ReportReason } from "@/lib/reports/reasons";
import { cn } from "cn";

export interface ReportTarget {
  name: string;
  /** Known at a table… */
  userId?: string;
  /** …and on a profile. */
  gamerTag?: string;
}

/** « Signaler Kevin » : why, a few words, then a thank you. */
export function ReportCard({
  players,
  roomId,
  onClose,
}: {
  /** More than one: the window first asks who. */
  players: ReportTarget[];
  roomId?: string;
  onClose: () => void;
}) {
  const id = useId();
  const sending = useRef(false);
  const [player, setPlayer] = useState(players.length === 1 ? players[0] : null);
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [text, setText] = useState("");
  const [state, setState] = useState<"writing" | "sending" | "sent">("writing");
  const [error, setError] = useState<string | null>(null);

  if (!player) {
    return (
      <FrameCard
        key="who"
        title="Signaler qui ?"
        onClose={onClose}
        actions={
          <>
            {players.map((one) => (
              <CardButton key={one.userId} tone="mauve" onClick={() => setPlayer(one)}>
                <span className="block truncate">{one.name}</span>
              </CardButton>
            ))}
            <CardButton tone="link" onClick={onClose}>
              Annuler
            </CardButton>
          </>
        }
      />
    );
  }

  if (state === "sent") {
    return (
      <FrameCard
        key="sent"
        title="Merci."
        onClose={onClose}
        actions={
          <CardButton main onClick={onClose}>
            Fermer
          </CardButton>
        }
      >
        Une personne va regarder.
      </FrameCard>
    );
  }

  const needsText = reason === "other";

  async function send() {
    if (!player || sending.current) return;
    sending.current = true;
    setState("sending");
    setError(null);
    const result = await reportPlayerAction({
      userId: player.userId,
      gamerTag: player.gamerTag,
      roomId,
      reason,
      text,
    }).catch(() => ({ ok: false as const, message: "Ça n’a pas marché. Réessaie." }));
    sending.current = false;
    if (!result.ok) setError(result.message);
    setState(result.ok ? "sent" : "writing");
  }

  return (
    <FrameCard
      key="report"
      title={<span className="wrap-anywhere">Signaler {player.name}</span>}
      onClose={onClose}
      actions={
        <>
          {error && (
            <p role="alert" className="rounded-xl bg-[#fde8e5] px-3.5 py-2.5 text-[15px] leading-5 font-semibold text-[#a92318]">
              {error}
            </p>
          )}
          <CardButton
            main
            disabled={state === "sending" || !reason || (needsText && !text.trim())}
            onClick={() => void send()}
          >
            {state === "sending" ? "Un instant…" : "Envoyer"}
          </CardButton>
          <CardButton tone="link" onClick={onClose}>
            Annuler
          </CardButton>
        </>
      }
    >
      <div className="text-left text-base text-[#14102b]">
        <fieldset className="min-w-0">
          <legend className="mb-2 font-semibold">Pourquoi ?</legend>
          <div className="grid gap-1.5">
            {Object.entries(REPORT_REASONS).map(([value, label]) => (
              <label
                key={value}
                className={cn(
                  "relative flex min-h-11 cursor-pointer items-center rounded-xl border-2 border-[#d8d2e6] bg-white px-3 py-1 text-[15.5px] leading-5 font-semibold hover:border-[#a79fc9] has-checked:border-[#b87c00] has-checked:bg-[#ffd54a]",
                  INK_FOCUS,
                )}
              >
                <input
                  type="radio"
                  name={`${id}-reason`}
                  checked={reason === value}
                  onChange={() => setReason(value as ReportReason)}
                  className="absolute inset-0 cursor-[inherit] opacity-0"
                />
                {label}
              </label>
            ))}
          </div>
        </fieldset>
        <label htmlFor={`${id}-text`} className="mt-4 block font-semibold">
          Que s’est-il passé ?{!needsText && <span className="font-normal text-[#6b6380]"> Si tu veux</span>}
        </label>
        <textarea
          id={`${id}-text`}
          value={text}
          onChange={(event) => setText(event.target.value)}
          required={needsText}
          maxLength={REPORT_TEXT_MAX}
          className="mt-1.5 block h-24 w-full resize-none rounded-xl border-2 border-[#d8d2e6] bg-white px-3 py-2 text-base outline-[#5b3fd0] focus-visible:outline-3"
        />
      </div>
    </FrameCard>
  );
}
