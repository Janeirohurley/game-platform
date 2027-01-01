"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowDownToLine, ArrowUpFromLine, CircleUser, Store } from "lucide-react";

import { FOCUS } from "@/components/arcade-styles";
import { Bar, Item } from "@/components/bottom-bar";
import { signOut } from "@/lib/auth-client";
import { cn } from "cn";

const ICON = { "aria-hidden": true, strokeWidth: 2.2, className: "size-6" } as const;

const PAGES = [
  { href: "/agent", label: "Accueil", here: /^\/agent$/, icon: <Store {...ICON} /> },
  { href: "/agent/depot", label: "Dépôt", here: /^\/agent\/depot/, icon: <ArrowDownToLine {...ICON} /> },
  { href: "/agent/retrait", label: "Retrait", here: /^\/agent\/retrait/, icon: <ArrowUpFromLine {...ICON} /> },
  { href: "/agent/compte", label: "Compte", here: /^\/agent\/compte/, icon: <CircleUser {...ICON} /> },
];

/** Under the thumb of an agent: their own pages, no game. */
export function AgentBar() {
  return (
    <Bar>
      {PAGES.map(({ href, label, here, icon }) => (
        <Item key={href} href={href} here={here} icon={icon}>
          {label}
        </Item>
      ))}
    </Bar>
  );
}

export function AgentHeader() {
  const pathname = usePathname();
  const [leaving, setLeaving] = useState(false);
  return (
    <header className="relative z-30 mx-auto flex h-[70px] w-full max-w-[1520px] shrink-0 items-center justify-between gap-6 px-[18px] lg:h-[101px] lg:px-10 xl:px-12">
      <Link href="/agent" aria-label="Game Arena, espace agent" className={cn("flex items-center gap-2 rounded-lg font-(family-name:--font-lilita) text-xl lg:gap-3 lg:text-[28px]", FOCUS)}>
        <span className="relative size-8 shrink-0 lg:size-[42px]">
          <Image src="/home/dice.svg" alt="" fill sizes="42px" />
        </span>
        Game Arena
      </Link>
      <nav aria-label="Navigation principale" className="ml-auto hidden gap-8 min-[1120px]:flex">
        {PAGES.map(({ href, label, here }) => (
          <Link
            key={href}
            href={href}
            aria-current={here.test(pathname) ? "page" : undefined}
            className={cn("flex min-h-11 items-center rounded-lg text-[17px] font-medium text-white/85 hover:text-white aria-[current=page]:font-bold aria-[current=page]:text-[#ffd54a]", FOCUS)}
          >
            {label}
          </Link>
        ))}
      </nav>
      <button
        type="button"
        disabled={leaving}
        onClick={() => {
          setLeaving(true);
          // A full load: nothing of this account stays in the pages already read.
          // eslint-disable-next-line @next/next/no-location-assign-relative-destination
          void signOut().then(() => window.location.assign("/sign-in"), () => setLeaving(false));
        }}
        className={cn("min-h-11 cursor-pointer rounded-full bg-white/15 px-4 text-[14px] font-bold hover:bg-white/25 disabled:opacity-60 lg:px-6 lg:text-[17px]", FOCUS)}
      >
        {leaving ? "Déconnexion…" : "Se déconnecter"}
      </button>
    </header>
  );
}
