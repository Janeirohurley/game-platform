"use client";

import { useEffect, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";

import { CardButton, FrameCard } from "@/components/game-frame/frame-card";
import { PayCard } from "@/components/paid/pay-card";
import { AskCard } from "@/components/realtime/match/ask-card";
import { SignInCard } from "@/components/realtime/match/sign-in-card";
import { ofName } from "@/lib/games/paid";
import { tableTitle } from "@/lib/games/registry";
import { termsOf } from "@/lib/games/stake";
import { entryOf, type Party } from "@/lib/parties/parties";
import { saveIntent, type Intent } from "@/lib/realtime/intent";

/**
 * Taking a seat or watching, from any page that shows matches: the same
 * windows as the list of each game, then the page of that game.
 */
export function usePartyJoin({
  signedIn,
  parties,
  answered,
  onFree,
}: {
  signedIn: boolean;
  parties: readonly Party[];
  answered: boolean;
  /** Shows the free tables, from a price too high. */
  onFree: () => void;
}) {
  const router = useRouter();
  const [asked, setAsked] = useState<{ party: Party; card: "pay" | "replace" | "sign-in" | "back" } | null>(null);
  /** The page is on its way: a second press does nothing. */
  const [leaving, setLeaving] = useState(false);
  const close = () => setAsked(null);

  const go = (gameSlug: string, intent: Omit<Intent, "back">) => {
    if (leaving) return;
    setLeaving(true);
    close();
    const { pathname, search } = window.location;
    saveIntent({ ...intent, back: pathname + search });
    router.push(`/games/${gameSlug}/play`);
  };
  const play = (party: Party) => {
    if (!signedIn) return setAsked({ party, card: "sign-in" });
    if (entryOf(party.room)) return setAsked({ party, card: "pay" });
    // With an old stake, the table itself asks before the seat.
    if (party.left > 0 && party.price === 0) return setAsked({ party, card: "replace" });
    go(party.game.slug, { roomId: party.id, mode: "play" });
  };
  // Back from the sign-in page, at the table chosen before it. Never by
  // itself: whoever opens the link presses the button again.
  useEffect(() => {
    if (!answered) return;
    const url = new URL(window.location.href);
    const table = url.searchParams.get("table");
    if (!table) return;
    url.searchParams.delete("table");
    window.history.replaceState(null, "", url);
    const party = parties.find(({ id }) => id === table);
    if (!signedIn || party?.group !== "rejoindre") return;
    // Read once from the address, it cannot be derived.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setAsked({
      party,
      card: entryOf(party.room) ? "pay" : party.left > 0 && party.price === 0 ? "replace" : "back",
    });
  }, [answered, parties, signedIn]);

  const watch = (party: Party) => go(party.game.slug, { roomId: party.id, mode: "watch" });

  const entry = asked && entryOf(asked.party.room);
  let card: ReactNode = null;
  if (asked?.card === "sign-in") {
    card = <SignInCard tableId={asked.party.id} onClose={close} />;
  } else if (asked?.card === "replace") {
    card = (
      <AskCard
        onAsk={() => go(asked.party.game.slug, { roomId: asked.party.id, mode: "play" })}
        onClose={close}
      />
    );
  } else if (asked?.card === "back") {
    const host = asked.party.room.metadata?.hostName;
    card = (
      <FrameCard
        title={<span className="wrap-anywhere">{host ? `La table ${ofName(host)}` : "Ta table"}</span>}
        onClose={close}
        actions={
          <>
            <CardButton
              main
              onClick={() => go(asked.party.game.slug, { roomId: asked.party.id, mode: "play" })}
            >
              Demander à jouer
            </CardButton>
            <CardButton onClick={close}>Voir les autres parties</CardButton>
          </>
        }
      >
        {tableTitle(asked.party.game.id, asked.party.room.metadata?.variant)}. L’hôte doit t’accepter pour jouer.
      </FrameCard>
    );
  } else if (asked && entry) {
    const { metadata } = asked.party.room;
    card = (
      <PayCard
        gameTitle={tableTitle(asked.party.game.id, metadata?.variant)}
        hostName={metadata?.hostName || "L’hôte"}
        players={metadata?.targetPlayers ?? 2}
        stake={entry}
        rakeBps={metadata?.rakeBps ?? 0}
        onPay={() =>
          go(asked.party.game.slug, { roomId: asked.party.id, mode: "play", agreed: termsOf(entry) })
        }
        onClose={close}
        onFree={() => {
          close();
          onFree();
        }}
      />
    );
  }
  return { play, watch, go, card };
}
