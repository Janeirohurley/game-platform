"use client";

import { useSyncExternalStore, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { CircleUser, Gamepad2, LogIn, Plus, Radio, WalletCards } from "lucide-react";

import { useResilientSession } from "@/components/auth/use-resilient-session";
import { LiveCount } from "@/components/parties/live-count";
import { GAMES, getGameBySlug, onlineGames } from "@/lib/games/registry";
import { useLiveRooms } from "@/lib/realtime/live-rooms";

const ICON = { "aria-hidden": true, strokeWidth: 2.2, className: "size-6" } as const;
const ITEM =
  "relative flex w-[66px] flex-col items-center justify-end gap-[3px] rounded-lg pb-[9px] text-[12.5px] leading-[1.2] font-semibold outline-white focus-visible:outline-3 focus-visible:-outline-offset-3 aria-[current=page]:font-bold aria-[current=page]:text-[#ffd54a] max-[359px]:w-[58px]";

export function Item({ href, here, icon, prefetch, children }: { href: string; here?: RegExp; icon: ReactNode; prefetch?: boolean; children: ReactNode }) {
  const pathname = usePathname();
  return (
    <Link href={href} prefetch={prefetch} aria-current={here?.test(pathname) ? "page" : undefined} className={ITEM}>
      {icon}
      {children}
    </Link>
  );
}

const subscribe = () => () => {};

/**
 * Under the thumb on a phone and a tablet. The other pages stay in the menu of
 * the header. Hidden while a text is typed: the keyboard needs the room. It
 * comes back a little later: at once, it would take the press on a button which
 * was under it.
 */
export function Bar({ children }: { children: ReactNode }) {
  return (
    <>
      {/* The end of the page stays above the bar. */}
      <div aria-hidden className="h-[calc(78px+env(safe-area-inset-bottom))] shrink-0 min-[1120px]:hidden" />
      <nav
        aria-label="Accès rapide"
        className="fixed inset-x-0 bottom-0 z-20 flex h-[calc(70px+env(safe-area-inset-bottom))] justify-center gap-[2%] border-t border-white/12 bg-[#14102b] px-1.5 pb-[env(safe-area-inset-bottom)] text-white transition-[visibility] delay-300 duration-0 in-[:has(:is(input:not([type=radio],[type=checkbox]),textarea):focus)]:invisible in-[:has(:is(input:not([type=radio],[type=checkbox]),textarea):focus)]:delay-0 min-[1120px]:hidden"
      >
        {children}
      </nav>
    </>
  );
}

export function BottomBar() {
  const router = useRouter();
  const pathname = usePathname();
  const { session, isLoadingSession } = useResilientSession();
  const { closedGames } = useLiveRooms();
  const first = onlineGames(closedGames)[0] ?? GAMES[0];
  // The site draws the page without the session: the first drawing here too.
  const mounted = useSyncExternalStore(subscribe, () => true, () => false);

  return (
    <Bar>
      <Item href="/games" prefetch here={/^\/games/} icon={<Gamepad2 {...ICON} />}>
        Jeux
      </Item>
      <Item href="/parties" here={/^\/parties$/} icon={<Radio {...ICON} />}>
        Parties
        <LiveCount className="absolute top-[5px] left-9 h-[18px] min-w-[18px] px-[5px] text-[11.5px] leading-[18px]" />
      </Item>
      <Link
        href={`/games/${first.slug}/prepare`}
        onClick={(event) => {
          // The game on screen, or the one of the filters, before the first one.
          const slug = /^\/games\/([^/]+)/.exec(pathname)?.[1] ??
            new URLSearchParams(window.location.search).get("jeu");
          const game = slug && getGameBySlug(slug);
          if (!game || closedGames.includes(game.id)) return;
          event.preventDefault();
          router.push(`/games/${slug}/prepare`);
        }}
        className={ITEM}
      >
        <span className="-mt-[26px] grid size-[52px] place-items-center rounded-full border-4 border-[#14102b] bg-[#ffd54a] text-[#14102b]">
          <Plus {...ICON} />
        </span>
        Jouer
      </Link>
      {!mounted || isLoadingSession ? (
        <span aria-hidden className="w-[calc(132px+2%)]" />
      ) : session ? (
        <>
          <Item href="/wallet" here={/^\/wallet/} icon={<WalletCards {...ICON} />}>
            Points
          </Item>
          <Item href="/profile" here={/^\/profile$/} icon={<CircleUser {...ICON} />}>
            Profil
          </Item>
        </>
      ) : (
        <Item href="/sign-in" icon={<LogIn {...ICON} />}>
          Connexion
        </Item>
      )}
    </Bar>
  );
}
