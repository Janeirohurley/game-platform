"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

import { FOCUS } from "@/components/arcade-styles";
import { plural } from "@/components/profile/profile-shared";
import { partiesHref, sortParties } from "@/lib/parties/parties";
import type { PartyViewer } from "@/lib/parties/viewer";
import { cn } from "cn";

import { useParties } from "./live-count";
import { LILITA, PARTY_LIST, PartyCard } from "./party-card";
import { usePartyJoin } from "./use-party-join";

/** « 4 parties » under the box of a game; nothing at zero. */
export function GameLiveLink({ slug, name }: { slug: string; name: string }) {
  const count = useParties().parties.filter(({ game }) => game.slug === slug).length;
  if (count === 0) return null;
  return (
    <Link
      href={partiesHref({ jeu: slug })}
      aria-label={`${plural(count, "partie")} en direct : ${name}`}
      className={cn(
        FOCUS,
        "inline-flex h-8 items-center gap-1.5 rounded-full bg-white/13 px-2.5 text-[13px] max-[359px]:gap-1 max-[359px]:px-1.5 max-[359px]:text-xs md:text-sm font-bold whitespace-nowrap hover:bg-white/23 focus-visible:outline-offset-2 min-[1200px]:h-[38px] min-[1200px]:px-[18px] min-[1200px]:text-base",
      )}
    >
      <span aria-hidden className="size-2.5 shrink-0 rounded-full bg-[#3fdc8a] motion-safe:animate-pulse" />
      {plural(count, "partie")}
    </Link>
  );
}

/** « Ça joue en ce moment »: two matches of the library page, nothing without any. */
export function LivePreview() {
  const router = useRouter();
  const { parties, answered, offset } = useParties();
  const [viewer, setViewer] = useState<PartyViewer | null>(null);
  const some = parties.length > 0;

  // Asked by the browser, and only for a match to show: the page itself holds nothing personal.
  useEffect(() => {
    if (!some) return;
    const leave = new AbortController();
    fetch("/api/parties/viewer", { signal: leave.signal })
      .then((answer) => (answer.ok ? answer.json() : Promise.reject(new Error(`viewer: ${answer.status}`))))
      .then(setViewer)
      .catch((error: unknown) => {
        if (!leave.signal.aborted) console.error("[parties]", error);
      });
    return () => leave.abort();
  }, [some]);

  const { play, watch, card } = usePartyJoin({
    signedIn: viewer?.signedIn ?? false,
    parties,
    answered,
    onFree: () => router.push(partiesHref({ voir: "rejoindre", monnaie: "gratuit" })),
  });
  if (!some || !viewer) return null;
  return (
    <section aria-labelledby="live" className="mx-auto w-full max-w-[1520px] px-5 pb-10 md:px-12 lg:px-[68px]">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-4 md:mb-3.5">
        <h2 id="live" className={cn(LILITA, "text-[23px] leading-[1.1] md:text-[28px]")}>
          Ça joue en ce moment
        </h2>
        <Link href="/parties" className={cn(FOCUS, "rounded font-bold text-[#ffd54a] hover:underline")}>
          {parties.length > 1 ? `Voir les ${plural(parties.length, "partie")}` : "Voir la partie"}
        </Link>
      </div>
      <ul className={PARTY_LIST}>
        {sortParties(parties, "libres").slice(0, 2).map((party) => (
          <PartyCard
            key={party.id}
            party={party}
            offset={offset}
            viewer={viewer}
            showMoney={viewer.paidOpen}
            onPlay={() => play(party)}
            onWatch={() => watch(party)}
          />
        ))}
      </ul>
      {card}
    </section>
  );
}
