"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";

import { ARCADE_FONTS } from "@/components/arcade-fonts";
import { signOut } from "@/lib/auth-client";
import { cn } from "cn";
import m from "./admin-menu.module.css";
import { AdminIcon, type AdminIconName } from "./icons";
import { ModalFrame } from "./modal";
import { Face, LILITA } from "./ui";

interface Item {
  title: string;
  /** Null: the page does not exist yet. */
  href: string | null;
  icon: AdminIconName;
}

const HOME: Item = { title: "Tableau de bord", href: "/admin", icon: "dashboard" };
const WITHDRAWALS: Item = { title: "Retraits", href: "/admin/withdrawals", icon: "withdrawals" };
const DEPOSITS: Item = { title: "Dépôts", href: "/admin/deposits", icon: "deposits" };
const PLAYERS: Item = { title: "Joueurs", href: "/admin/gamers", icon: "player" };
const AGENTS: Item = { title: "Agents", href: "/admin/agents", icon: "agents" };
const REPORTS: Item = { title: "Signalements", href: "/admin/signalements", icon: "warning" };

const GROUPS: { label: string; items: Item[] }[] = [
  {
    label: "Joueurs",
    items: [
      { title: "Utilisateurs", href: "/admin/users", icon: "users" },
      PLAYERS,
      REPORTS,
      { title: "Robots", href: "/admin/bots", icon: "robot" },
    ],
  },
  {
    label: "Parties",
    items: [
      { title: "Jeux", href: "/admin/games", icon: "games" },
      { title: "Parties", href: "/admin/matches", icon: "matches" },
      { title: "En direct", href: "/admin/rooms", icon: "live" },
    ],
  },
  {
    label: "Argent",
    items: [
      DEPOSITS,
      WITHDRAWALS,
      { title: "Points", href: "/admin/wallets", icon: "points" },
      { title: "Tarifs", href: "/admin/settings", icon: "rates" },
      { title: "Mouvements", href: "/admin/transactions", icon: "movements" },
      { title: "Compte du site", href: "/admin/caisse", icon: "siteAccount" },
    ],
  },
  {
    label: "Agents",
    items: [AGENTS, { title: "Réglages agents", href: "/admin/reglages-agents", icon: "rates" }],
  },
  {
    label: "Suivi",
    items: [
      { title: "Statistiques", href: null, icon: "statistics" },
      { title: "Mails", href: "/admin/mails", icon: "mail" },
      { title: "Mettre en pause", href: "/admin/pause", icon: "clock" },
      { title: "Sauvegardes", href: "/admin/sauvegardes", icon: "download" },
      { title: "Journal", href: "/admin/audit", icon: "journal" },
    ],
  },
];

const VIOLET =
  "bg-[#33207a] bg-[radial-gradient(#1f125026_1px,transparent_1.5px),radial-gradient(circle_at_55%_35%,#4a30a8,#33207a_55%,#1f1250)] bg-size-[6px_6px,auto] text-white";
const FOCUS_VIOLET =
  "focus-visible:outline-3 focus-visible:-outline-offset-3 focus-visible:outline-white aria-[current=page]:focus-visible:outline-[#14102b]";

/** The page itself or one below it: a player sheet lights « Joueurs ». */
const isOpen = (href: string | null, path: string) =>
  href !== null &&
  (path === href || (href !== "/admin" && path.startsWith(`${href}/`)) || (href === "/admin/gamers" && path.startsWith("/admin/comptes/")));

function Brand({ children }: { children?: ReactNode }) {
  return (
    <div className={cn("flex shrink-0 items-start gap-[11px]", m.brand)}>
      <Image src="/home/dice.svg" alt="" width={32} height={34} className="w-8" />
      <p className="min-w-0 flex-1">
        <span className={cn(LILITA, "block text-[22px] leading-6")}>Game Arena</span>
        <span className="block text-[13px] leading-[17px] text-[#d6cff0]">Administration v{process.env.NEXT_PUBLIC_VERSION}</span>
      </p>
      {children}
    </div>
  );
}

/** What waits for an answer. */
interface Waiting {
  deposits: number;
  withdrawals: number;
  agents: number;
  reports: number;
}

function MenuLink({ item, waiting, onNavigate }: { item: Item; waiting: Waiting; onNavigate?: () => void }) {
  const badge =
    item === DEPOSITS
      ? waiting.deposits
      : item === WITHDRAWALS
        ? waiting.withdrawals
        : item === AGENTS
          ? waiting.agents
          : item === REPORTS
            ? waiting.reports
            : 0;
  const open = isOpen(item.href, usePathname());
  const line = "flex flex-1 items-center gap-3 rounded-[11px] px-3.5 text-base leading-5 font-medium";
  const inside = (
    <>
      <AdminIcon name={item.icon} />
      <span className="flex-1">{item.title}</span>
    </>
  );

  if (!item.href) {
    return (
      <span aria-disabled="true" className={cn(line, "text-[#b9b0dc]")}>
        {inside}
        <span className="text-[13px]">bientôt</span>
      </span>
    );
  }
  return (
    <Link
      href={item.href}
      onClick={onNavigate}
      aria-current={open ? "page" : undefined}
      className={cn(
        line,
        "transition-colors hover:bg-white/10 aria-[current=page]:bg-[#ffd54a] aria-[current=page]:font-bold aria-[current=page]:text-[#14102b] motion-reduce:transition-none",
        FOCUS_VIOLET,
      )}
    >
      {inside}
      {badge > 0 && (
        <span className="-mr-0.5 grid h-6 min-w-7 place-items-center rounded-full bg-[#e23a2b] px-2 text-sm font-bold text-white">
          {badge}
          <span className="sr-only"> à traiter</span>
        </span>
      )}
    </Link>
  );
}

/** The links scroll when the screen is low; the account stays below. */
function Menu({
  name,
  image,
  waiting,
  onNavigate,
}: {
  name: string;
  image: string | null;
  waiting: Waiting;
  onNavigate?: () => void;
}) {
  const router = useRouter();
  const path = usePathname();
  const [leaving, setLeaving] = useState(false);
  const nav = useRef<HTMLElement>(null);

  // On a low screen the menu scrolls: it fades only where links remain, and
  // the open page comes to the middle.
  useEffect(() => {
    const element = nav.current;
    if (!element) return;
    const fade = () => {
      const below = element.scrollHeight - element.clientHeight - element.scrollTop;
      element.style.setProperty("--up", element.scrollTop > 2 ? "26px" : "0px");
      element.style.setProperty("--down", below > 2 ? "26px" : "0px");
    };
    const open = element.querySelector("[aria-current=page]");
    if (open) {
      const line = open.getBoundingClientRect();
      const box = element.getBoundingClientRect();
      element.scrollTop += line.top + line.height / 2 - box.top - box.height / 2;
    }
    const watcher = new ResizeObserver(fade);
    watcher.observe(element);
    element.addEventListener("scroll", fade, { passive: true });
    return () => {
      watcher.disconnect();
      element.removeEventListener("scroll", fade);
    };
  }, [path]);

  async function leave() {
    setLeaving(true);
    try {
      await signOut();
      router.push("/");
      router.refresh();
    } finally {
      setLeaving(false);
    }
  }

  return (
    <>
      <nav ref={nav} aria-label="Administration" className={m.nav}>
        <div className={m.line}>
          <MenuLink item={HOME} waiting={waiting} onNavigate={onNavigate} />
        </div>
        {GROUPS.map((group) => (
          <section key={group.label} aria-label={group.label}>
            <p aria-hidden className={m.title}>
              {group.label}
            </p>
            <ul role="list">
              {group.items.map((item) => (
                <li key={item.title} className={m.line}>
                  <MenuLink item={item} waiting={waiting} onNavigate={onNavigate} />
                </li>
              ))}
            </ul>
          </section>
        ))}
      </nav>
      <div className={cn("flex shrink-0 items-center gap-2.5 border-t-[1.5px] border-white/15", m.me)}>
        <Face src={image} className="size-9" />
        <p className="min-w-0 flex-1">
          <span className="block truncate text-[15px] leading-[18px] font-bold">{name}</span>
          <span className="block text-[12.5px] leading-4 text-[#d6cff0]">Admin</span>
        </p>
        <button
          type="button"
          onClick={leave}
          disabled={leaving}
          aria-label="Se déconnecter"
          title="Se déconnecter"
          className={cn("grid size-11 cursor-pointer place-items-center rounded-xl text-[#d6cff0] hover:bg-white/10 disabled:opacity-50", FOCUS_VIOLET)}
        >
          <AdminIcon name="signOut" />
        </button>
      </div>
    </>
  );
}

const TAB =
  "flex h-full w-full flex-col items-center justify-center gap-px text-[12.5px] leading-4 font-semibold text-[#6b6380] aria-[current]:font-bold aria-[current]:text-[#14102b] outline-[#5b3fd0] focus-visible:outline-3 focus-visible:-outline-offset-3";

function TabIcon({ item, count = 0 }: { item: Pick<Item, "icon">; count?: number }) {
  return (
    <span className="relative grid h-[30px] w-14 place-items-center rounded-full [[aria-current]>&]:bg-[#ffd54a]">
      <AdminIcon name={item.icon} className="size-6" />
      {count > 0 && (
        <span className="absolute -top-1 left-[34px] grid h-[18px] min-w-[18px] place-items-center rounded-full bg-[#e23a2b] px-1 text-xs font-bold text-white">
          {count}
        </span>
      )}
    </span>
  );
}

export function AdminShell({
  name,
  image,
  waiting,
  pause,
  children,
}: {
  name: string;
  image: string | null;
  waiting: Waiting;
  /** The site is closed to the players until then. */
  pause: string | null;
  children: ReactNode;
}) {
  const path = usePathname();
  const [menu, setMenu] = useState(false);
  const close = () => setMenu(false);
  const tabs = [{ ...HOME, title: "Accueil" }, WITHDRAWALS, PLAYERS];

  return (
    <div lang="fr" className={cn(ARCADE_FONTS, "min-h-dvh bg-[#f3f0fa] pt-[env(safe-area-inset-top)] pr-[env(safe-area-inset-right)] pl-[env(safe-area-inset-left)] text-[#14102b] lg:flex")}>
      <aside className={cn("sticky top-0 flex h-dvh w-[248px] shrink-0 flex-col max-lg:hidden", m.side, VIOLET)}>
        <Brand />
        <Menu name={name} image={image} waiting={waiting} />
      </aside>

      <header className={cn("flex h-[60px] items-center px-4 lg:hidden", VIOLET)}>
        <Link href="/admin" className={cn("flex items-center gap-2 rounded-lg", FOCUS_VIOLET)}>
          <Image src="/home/dice.svg" alt="" width={27} height={29} className="w-[27px]" />
          <span className={cn(LILITA, "text-[19px]")}>Game Arena</span>
          <span className="ml-1 text-[13px] font-bold text-[#ffd54a]">Admin</span>
        </Link>
        <Link
          href="/"
          aria-label="Voir le site"
          className={cn("ml-auto grid size-11 place-items-center rounded-xl", FOCUS_VIOLET)}
        >
          <AdminIcon name="site" className="size-[23px]" />
        </Link>
        <Face src={image} className="ml-px size-[30px]" />
      </header>

      <main className="min-w-0 flex-1 px-3 pt-[15px] pb-[calc(82px+env(safe-area-inset-bottom))] lg:px-8 lg:pt-[26px] lg:pb-8">
        {pause && path !== "/admin/pause" && (
          <Link href="/admin/pause" className="mb-3 block rounded-[14px] bg-[#fff0bf] px-4 py-3 text-[15px] leading-[22px] font-semibold text-[#6e4a00] outline-[#5b3fd0] hover:underline focus-visible:outline-3">
            Le site est en pause pour les joueurs jusqu’au {pause}. Le rouvrir
          </Link>
        )}
        {children}
      </main>

      <nav
        aria-label="Raccourcis"
        className="fixed inset-x-0 bottom-0 z-40 grid h-[calc(66px+env(safe-area-inset-bottom))] grid-cols-4 border-t-[1.5px] border-[#e6e0f2] bg-white pb-[env(safe-area-inset-bottom)] lg:hidden"
      >
        {tabs.map((item) => (
          <Link
            key={item.title}
            href={item.href!}
            aria-current={isOpen(item.href, path) ? "page" : undefined}
            className={TAB}
          >
            <TabIcon item={item} count={item === WITHDRAWALS ? waiting.withdrawals : 0} />
            {item.title}
          </Link>
        ))}
        <button
          type="button"
          onClick={() => setMenu(true)}
          aria-haspopup="dialog"
          aria-current={tabs.some((item) => isOpen(item.href, path)) ? undefined : "true"}
          className={cn(TAB, "cursor-pointer")}
        >
          <TabIcon item={{ icon: "menu" }} count={waiting.deposits} />
          Menu
        </button>
      </nav>

      {menu && (
        <ModalFrame
          label="Menu"
          onClose={close}
          className={cn("m-0 flex h-dvh max-h-none w-[318px] max-w-[calc(100%-3rem)] flex-col", m.window, VIOLET)}
        >
          <Brand>
            <button
              type="button"
              onClick={close}
              aria-label="Fermer le menu"
              className={cn("-mt-1 -mr-3 grid size-11 cursor-pointer place-items-center rounded-xl", FOCUS_VIOLET)}
            >
              <AdminIcon name="close" className="size-[26px]" />
            </button>
          </Brand>
          <Menu name={name} image={image} waiting={waiting} onNavigate={close} />
        </ModalFrame>
      )}
    </div>
  );
}
