"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowRight,
  Bell,
  ChevronLeft,
  ChevronRight,
  Dices,
  Flame,
  Gamepad2,
  Globe,
  Joystick,
  LayoutGrid,
  Menu,
  Monitor,
  Search,
  Sparkles,
  Swords,
  Users,
  X,
} from "lucide-react";

import { useResilientSession } from "@/components/auth/use-resilient-session";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { cn } from "cn";

import type { GameEntry, GameCategory } from "@/lib/games/registry";

type FilterCategory = "All" | GameCategory;
type ModeFilter = "all" | "online" | "local";

interface GamesBrowserProps {
  games: GameEntry[];
  categories: GameCategory[];
}

const SURFACE = {
  page: "bg-[#090B12]",
  bar: "bg-[#101521]",
  card: "bg-[#101521]",
  field: "bg-[#171D2B]",
  hover: "hover:bg-white/[0.05]",
  border: "border-white/[0.06]",
  ring: "ring-white/[0.07]",
  text: "text-white",
  muted: "text-white/45",
};

const CATEGORY_ICON: Record<string, typeof Dices> = {
  Board: Dices,
  Strategy: Swords,
  Arcade: Joystick,
  Action: Flame,
  Puzzle: Sparkles,
};

function categoryIcon(name: string) {
  return CATEGORY_ICON[name] ?? Gamepad2;
}

function matchesQuery(game: GameEntry, query: string) {
  if (!query) return true;
  return [game.title, game.description, game.category].some((value) =>
    value.toLowerCase().includes(query),
  );
}

function isOnline(game: GameEntry) {
  return game.status === "live" && game.playableOnline;
}

function playerRange(game: GameEntry) {
  return game.minPlayers === game.maxPlayers
    ? `${game.minPlayers}`
    : `${game.minPlayers}–${game.maxPlayers}`;
}

function LiveDot() {
  return (
    <span className="relative inline-flex size-1.5 shrink-0">
      <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-400/50 [animation-duration:2.4s]" />
      <span className="relative inline-flex size-1.5 rounded-full bg-emerald-400" />
    </span>
  );
}

function StatusLine({ game }: { game: GameEntry }) {
  return (
    <p className="flex items-center gap-1.5 text-[11px] text-white/45">
      {isOnline(game) ? (
        <>
          <LiveDot />
          <span className="text-emerald-300/90">En ligne</span>
        </>
      ) : (
        <span>Bientôt</span>
      )}
      <span className="text-white/25" aria-hidden>
        ·
      </span>
      <span className="truncate">{game.category}</span>
    </p>
  );
}

function Monogram({ game, large = false }: { game: GameEntry; large?: boolean }) {
  return (
    <div className="grid h-full w-full place-items-center bg-[#101521]">
      <span
        className={cn(
          "font-mono font-medium text-white/25",
          large ? "text-5xl" : "text-2xl",
        )}
      >
        {game.icon}
      </span>
    </div>
  );
}

function HeroTable({ game }: { game: GameEntry }) {
  return (
    <article className="overflow-hidden rounded-2xl bg-[#101521] ring-1 ring-inset ring-white/[0.07]">
      <div className="grid lg:grid-cols-[minmax(0,0.92fr)_minmax(0,1.08fr)]">
        <div className="order-2 flex flex-col justify-between gap-6 p-5 sm:p-7 lg:order-1 lg:p-8">
          <p className="flex items-center gap-2 text-[11px] font-medium">
            {isOnline(game) ? (
              <>
                <LiveDot />
                <span className="text-emerald-300/90">Table ouverte</span>
              </>
            ) : (
              <span className="text-white/45">Bientôt disponible</span>
            )}
            <span className="text-white/25" aria-hidden>
              ·
            </span>
            <span className="font-mono text-white/45">{game.category}</span>
          </p>

          <div>
            <h2 className="font-display text-3xl font-semibold leading-none text-white sm:text-4xl">
              {game.title}
            </h2>
            <p className="mt-3 max-w-md text-sm leading-6 text-white/60 line-clamp-3">
              {game.description}
            </p>
            <p className="mt-4 flex items-center gap-2 font-mono text-[12px] text-white/45">
              <Users className="size-3.5" strokeWidth={1.5} aria-hidden />
              <span className="tabular-nums">{playerRange(game)}</span>
              <span>joueurs</span>
            </p>
          </div>

          <div>
            <Link
              href={`/games/${game.slug}`}
              className="inline-flex h-10 items-center gap-2 rounded-[10px] bg-violet-500 px-4 text-sm font-medium text-white outline-none transition-colors hover:bg-violet-400 focus-visible:ring-2 focus-visible:ring-violet-400"
            >
              Jouer
              <ArrowRight className="size-4" strokeWidth={1.5} aria-hidden />
            </Link>
          </div>
        </div>

        <div className="relative order-1 min-h-[200px] overflow-hidden bg-[#090B12] lg:order-2 lg:min-h-[360px]">
          {game.image ? (
            <Image
              src={game.image}
              alt=""
              fill
              priority
              sizes="(max-width: 1024px) 100vw, 55vw"
              className="object-cover"
            />
          ) : (
            <Monogram game={game} large />
          )}
        </div>
      </div>
    </article>
  );
}

function GameTile({ game, priority = false }: { game: GameEntry; priority?: boolean }) {
  return (
    <article className="group relative flex flex-col overflow-hidden rounded-xl bg-[#101521] ring-1 ring-inset ring-white/[0.07] transition-colors duration-150 hover:ring-white/[0.16] focus-within:ring-white/25">
      <div className="relative aspect-square w-full overflow-hidden bg-[#090B12]">
        {game.image ? (
          <Image
            src={game.image}
            alt=""
            fill
            priority={priority}
            sizes="(max-width: 640px) 45vw, (max-width: 1280px) 22vw, 15rem"
            className="object-cover"
          />
        ) : (
          <Monogram game={game} />
        )}
      </div>

      <div className="flex items-center justify-between gap-2 border-t border-white/[0.06] px-3 py-2.5">
        <div className="min-w-0">
          <h3 className="truncate text-sm font-medium text-white">{game.title}</h3>
          <div className="mt-0.5">
            <StatusLine game={game} />
          </div>
        </div>
        <span className="flex shrink-0 items-center gap-1 text-[11px] text-white/45">
          <Users className="size-3" strokeWidth={1.5} aria-hidden />
          <span className="tabular-nums">{playerRange(game)}</span>
        </span>
      </div>

      <Link
        href={`/games/${game.slug}`}
        className="absolute inset-0 rounded-xl outline-none ring-violet-400 focus-visible:ring-2"
      >
        <span className="sr-only">Ouvrir {game.title}</span>
      </Link>
    </article>
  );
}

function FeatureCard({ game }: { game: GameEntry }) {
  return (
    <article className="group relative flex shrink-0 grow basis-64 snap-start flex-col overflow-hidden rounded-xl bg-[#101521] ring-1 ring-inset ring-white/[0.07] transition-colors duration-150 hover:ring-white/[0.16] focus-within:ring-white/25">
      <div className="relative aspect-video w-full overflow-hidden bg-[#090B12]">
        {game.image ? (
          <Image
            src={game.image}
            alt=""
            fill
            sizes="(max-width: 640px) 70vw, 20rem"
            className="object-cover"
          />
        ) : (
          <Monogram game={game} />
        )}
      </div>

      <div className="flex items-center justify-between gap-3 border-t border-white/[0.06] px-3 py-2.5">
        <div className="min-w-0">
          <h3 className="truncate text-sm font-medium text-white">{game.title}</h3>
          <div className="mt-0.5">
            <StatusLine game={game} />
          </div>
        </div>
        <span className="flex shrink-0 items-center gap-1 text-[11px] text-white/45">
          <Users className="size-3" strokeWidth={1.5} aria-hidden />
          <span className="tabular-nums">{playerRange(game)}</span>
        </span>
      </div>

      <Link
        href={`/games/${game.slug}`}
        className="absolute inset-0 rounded-xl outline-none ring-violet-400 focus-visible:ring-2"
      >
        <span className="sr-only">Ouvrir {game.title}</span>
      </Link>
    </article>
  );
}

function ScrollRow({
  title,
  count,
  children,
}: {
  title: string;
  count?: number;
  children: React.ReactNode;
}) {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const [atStart, setAtStart] = useState(true);
  const [atEnd, setAtEnd] = useState(true);

  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;

    const sync = () => {
      const overflow = track.scrollWidth - track.clientWidth;
      setAtStart(track.scrollLeft <= 2);
      setAtEnd(overflow <= 2 || track.scrollLeft >= overflow - 2);
    };

    sync();
    track.addEventListener("scroll", sync, { passive: true });
    const observer = new ResizeObserver(sync);
    observer.observe(track);
    for (const child of Array.from(track.children)) observer.observe(child);

    return () => {
      track.removeEventListener("scroll", sync);
      observer.disconnect();
    };
  }, [children]);

  const nudge = (direction: 1 | -1) => {
    const track = trackRef.current;
    if (!track) return;
    track.scrollBy({
      left: direction * Math.max(240, track.clientWidth * 0.8),
      behavior: "smooth",
    });
  };

  const scrollable = !atStart || !atEnd;

  return (
    <section className="mt-10">
      <div className="mb-3 flex items-baseline justify-between gap-4">
        <h2 className="flex items-baseline gap-2 font-display text-lg font-semibold text-white">
          {title}
          {typeof count === "number" && (
            <span className="font-mono text-[12px] font-normal tabular-nums text-white/35">
              {count}
            </span>
          )}
        </h2>
        {scrollable && (
          <div className="flex gap-1.5">
            <button
              type="button"
              onClick={() => nudge(-1)}
              disabled={atStart}
              aria-label={`Faire défiler ${title} vers la gauche`}
              className="grid size-8 place-items-center rounded-lg bg-white/[0.05] text-white/60 ring-1 ring-inset ring-white/[0.06] transition-colors hover:bg-white/[0.08] hover:text-white disabled:pointer-events-none disabled:opacity-25"
            >
              <ChevronLeft className="size-4" strokeWidth={1.5} aria-hidden />
            </button>
            <button
              type="button"
              onClick={() => nudge(1)}
              disabled={atEnd}
              aria-label={`Faire défiler ${title} vers la droite`}
              className="grid size-8 place-items-center rounded-lg bg-white/[0.05] text-white/60 ring-1 ring-inset ring-white/[0.06] transition-colors hover:bg-white/[0.08] hover:text-white disabled:pointer-events-none disabled:opacity-25"
            >
              <ChevronRight className="size-4" strokeWidth={1.5} aria-hidden />
            </button>
          </div>
        )}
      </div>

      <div
        ref={trackRef}
        className="flex snap-x gap-3 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {children}
      </div>
    </section>
  );
}

function SidebarLink({
  active,
  onClick,
  icon: Icon,
  label,
  count,
}: {
  active: boolean;
  onClick: () => void;
  icon: typeof LayoutGrid;
  label: string;
  count?: number;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={active ? "page" : undefined}
      className={cn(
        "flex h-9 w-full items-center gap-2.5 rounded-lg px-3 text-sm transition-colors",
        active
          ? "bg-white/[0.06] font-medium text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]"
          : cn("text-white/60", SURFACE.hover, "hover:text-white"),
      )}
    >
      <Icon
        className={cn(
          "size-[18px] shrink-0",
          active ? "text-white/70" : "text-white/45",
        )}
        strokeWidth={1.5}
        aria-hidden
      />
      <span className="truncate">{label}</span>
      {count !== undefined && (
        <span className="ml-auto font-mono text-[11px] tabular-nums text-white/35">
          {count}
        </span>
      )}
    </button>
  );
}

export function GamesBrowser({ games, categories }: GamesBrowserProps) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<FilterCategory>("All");
  const [mode, setMode] = useState<ModeFilter>("all");
  const [menuOpen, setMenuOpen] = useState(false);
  const searchRef = useRef<HTMLInputElement | null>(null);
  const { session, isLoadingSession } = useResilientSession();

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setMenuOpen(false);
      if (event.key !== "/" || event.metaKey || event.ctrlKey || event.altKey) {
        return;
      }
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }
      event.preventDefault();
      searchRef.current?.focus();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const normalizedQuery = query.trim().toLowerCase();

  const base = useMemo(
    () =>
      games.filter((game) => {
        if (mode === "online" && !isOnline(game)) return false;
        if (mode === "local" && isOnline(game)) return false;
        return matchesQuery(game, normalizedQuery);
      }),
    [games, mode, normalizedQuery],
  );

  const counts = useMemo(() => {
    const map = new Map<string, number>();
    for (const game of base) {
      map.set(game.category, (map.get(game.category) ?? 0) + 1);
    }
    return map;
  }, [base]);

  const visible = useMemo(
    () =>
      category === "All" ? base : base.filter((g) => g.category === category),
    [base, category],
  );

  const hasFilters = query !== "" || category !== "All" || mode !== "all";

  const ranked = useMemo(
    () =>
      [...visible].sort((a, b) => {
        const rank = (g: GameEntry) =>
          isOnline(g) ? 0 : g.status === "live" ? 1 : 2;
        return rank(a) - rank(b) || a.title.localeCompare(b.title);
      }),
    [visible],
  );

  const byCategory = useMemo(
    () =>
      categories
        .map((name) => ({
          name,
          games: visible.filter((g) => g.category === name),
        }))
        .filter((row) => row.games.length > 1),
    [categories, visible],
  );

  const onlineCount = games.filter(isOnline).length;
  const localCount = games.length - onlineCount;

  function resetFilters() {
    setQuery("");
    setCategory("All");
    setMode("all");
  }

  const sidebar = (
    <nav aria-label="Parcourir les jeux" className="space-y-6">
      <div className="space-y-1">
        <SidebarLink
          active={category === "All" && mode === "all" && query === ""}
          onClick={resetFilters}
          icon={LayoutGrid}
          label="Tous les jeux"
          count={games.length}
        />
        <SidebarLink
          active={mode === "online"}
          onClick={() => setMode(mode === "online" ? "all" : "online")}
          icon={Globe}
          label="Multijoueur"
          count={onlineCount}
        />
        <SidebarLink
          active={mode === "local"}
          onClick={() => setMode(mode === "local" ? "all" : "local")}
          icon={Monitor}
          label="Hors ligne"
          count={localCount}
        />
      </div>

      <div className="space-y-1 border-t border-white/[0.06] pt-5">
        <p className="px-3 pb-2 text-[12px] font-medium text-white/40">
          Catégories
        </p>
        {categories.map((name) => (
          <SidebarLink
            key={name}
            active={category === name}
            onClick={() => setCategory(category === name ? "All" : name)}
            icon={categoryIcon(name)}
            label={name}
            count={counts.get(name) ?? 0}
          />
        ))}
      </div>

      <div className="space-y-1 border-t border-white/[0.06] pt-5">
        {[
          { href: "/how-it-works", label: "Comment ça marche" },
          { href: "/community", label: "Communauté" },
        ].map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className={cn(
              "flex h-9 items-center rounded-lg px-3 text-sm text-white/55 transition-colors hover:text-white",
              SURFACE.hover,
            )}
          >
            {item.label}
          </Link>
        ))}
      </div>
    </nav>
  );

  return (
    <div className={cn("min-h-screen", SURFACE.page, SURFACE.text)}>
      <header
        className={cn(
          "sticky top-0 z-40 border-b backdrop-blur",
          SURFACE.bar,
          SURFACE.border,
        )}
      >
        <div className="mx-auto flex h-14 max-w-[1600px] items-center gap-3 px-3 sm:px-5">
          <button
            type="button"
            onClick={() => setMenuOpen((open) => !open)}
            aria-label={menuOpen ? "Fermer le menu" : "Ouvrir le menu"}
            aria-expanded={menuOpen}
            className={cn(
              "grid size-9 shrink-0 place-items-center rounded-lg text-white/60 transition-colors hover:text-white lg:hidden",
              SURFACE.hover,
            )}
          >
            {menuOpen ? (
              <X className="size-5" strokeWidth={1.5} aria-hidden />
            ) : (
              <Menu className="size-5" strokeWidth={1.5} aria-hidden />
            )}
          </button>

          <Link href="/" className="flex shrink-0 items-center gap-2 pr-2">
            <Gamepad2
              className="size-5 text-violet-400"
              strokeWidth={1.5}
              aria-hidden
            />
            <span className="hidden text-[15px] font-semibold tracking-tight text-white sm:block">
              Game Arena
            </span>
          </Link>

          <div className="mx-auto w-full max-w-sm">
            <label htmlFor="games-search" className="sr-only">
              Rechercher un jeu
            </label>
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-white/35"
                strokeWidth={1.5}
                aria-hidden
              />
              <input
                id="games-search"
                ref={searchRef}
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Rechercher un jeu"
                className="h-10 w-full rounded-[10px] bg-[#171D2B] pl-9 pr-10 text-sm text-white outline-none ring-1 ring-inset ring-white/10 transition placeholder:text-white/35 focus:ring-2 focus:ring-violet-400/60"
              />
              {query ? (
                <button
                  type="button"
                  onClick={() => setQuery("")}
                  aria-label="Effacer la recherche"
                  className="absolute right-2 top-1/2 grid size-6 -translate-y-1/2 place-items-center rounded-md text-white/45 transition-colors hover:bg-white/10 hover:text-white"
                >
                  <X className="size-3.5" strokeWidth={1.5} aria-hidden />
                </button>
              ) : (
                <kbd className="pointer-events-none absolute right-2.5 top-1/2 hidden -translate-y-1/2 rounded border border-white/10 bg-white/[0.04] px-1.5 py-0.5 font-mono text-[10px] text-white/40 sm:block">
                  /
                </kbd>
              )}
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {isLoadingSession ? (
              <div
                className="size-9 animate-pulse rounded-full bg-white/10"
                role="status"
                aria-label="Chargement de la session"
              />
            ) : session ? (
              <>
                <Link
                  href="/wallet"
                  aria-label="Notifications et portefeuille"
                  className={cn(
                    "hidden size-9 place-items-center rounded-lg text-white/60 transition-colors hover:text-white sm:grid",
                    SURFACE.hover,
                  )}
                >
                  <Bell className="size-4" strokeWidth={1.5} aria-hidden />
                </Link>
                <Link
                  href="/profile"
                  aria-label="Ouvrir ton profil"
                  className="rounded-full outline-none focus-visible:ring-2 focus-visible:ring-violet-400"
                >
                  <Avatar className="size-9 ring-1 ring-white/10 transition hover:ring-white/25">
                    {session.user.image ? (
                      <AvatarImage
                        className="object-cover"
                        src={session.user.image}
                        alt=""
                      />
                    ) : (
                      <AvatarFallback className="bg-white/10 text-xs font-medium text-white">
                        {session.user.name?.charAt(0).toUpperCase() ?? "?"}
                      </AvatarFallback>
                    )}
                  </Avatar>
                </Link>
              </>
            ) : (
              <Link
                href="/sign-in"
                className="inline-flex h-9 items-center rounded-[10px] bg-violet-500 px-4 text-sm font-medium text-white outline-none transition-colors hover:bg-violet-400 focus-visible:ring-2 focus-visible:ring-violet-400"
              >
                Connexion
              </Link>
            )}
          </div>
        </div>
      </header>

      <div className="mx-auto w-full max-w-[1600px] lg:grid lg:grid-cols-[15rem_minmax(0,1fr)]">
        <aside
          className={cn(
            "hidden border-r px-3 py-5 lg:block",
            SURFACE.border,
            "lg:sticky lg:top-14 lg:h-[calc(100vh-3.5rem)] lg:overflow-y-auto",
          )}
        >
          {sidebar}
        </aside>

        {menuOpen && (
          <>
            <button
              type="button"
              aria-label="Fermer le menu"
              onClick={() => setMenuOpen(false)}
              className="fixed inset-0 z-40 bg-black/60 lg:hidden"
            />
            <aside
              className={cn(
                "fixed inset-y-0 left-0 z-50 w-72 overflow-y-auto border-r px-3 py-5 lg:hidden",
                SURFACE.bar,
                SURFACE.border,
              )}
            >
              {sidebar}
            </aside>
          </>
        )}

        <main className="min-w-0 px-4 pb-20 pt-6 sm:px-6 lg:px-8">
          {visible.length === 0 ? (
            <div className="rounded-xl border border-white/[0.08] px-6 py-16 text-center">
              <p className="text-sm font-medium text-white">
                Aucun jeu ne correspond
              </p>
              <p className="mt-1.5 text-[13px] text-white/45">
                Essaie un autre mot, ou enlève les filtres.
              </p>
              <button
                type="button"
                onClick={resetFilters}
                className="mt-5 inline-flex h-9 items-center rounded-[10px] bg-violet-500 px-4 text-sm font-medium text-white outline-none transition-colors hover:bg-violet-400 focus-visible:ring-2 focus-visible:ring-violet-400"
              >
                Tout afficher
              </button>
            </div>
          ) : hasFilters ? (
            <>
              <div className="mb-5 flex flex-wrap items-center gap-3">
                <h1 className="text-xl font-medium text-white">
                  {category === "All" ? "Résultats" : category}
                </h1>
                <span className="font-mono text-[12px] tabular-nums text-white/40">
                  {visible.length}
                </span>
                <button
                  type="button"
                  onClick={resetFilters}
                  className="ml-auto inline-flex h-8 items-center gap-1.5 rounded-lg bg-white/[0.05] px-3 text-xs font-medium text-white/60 ring-1 ring-inset ring-white/[0.06] transition-colors hover:bg-white/[0.08] hover:text-white"
                >
                  <X className="size-3.5" strokeWidth={1.5} aria-hidden />
                  Effacer
                </button>
              </div>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
                {ranked.map((game, index) => (
                  <GameTile key={game.id} game={game} priority={index < 4} />
                ))}
              </div>
            </>
          ) : (
            <>
              <section>
                <HeroTable game={ranked[0]} />
              </section>

              {ranked.length > 1 && (
                <ScrollRow title="En vedette" count={ranked.length}>
                  {ranked.map((game) => (
                    <FeatureCard key={game.id} game={game} />
                  ))}
                </ScrollRow>
              )}

              {byCategory.map((row) => (
                <ScrollRow key={row.name} title={row.name} count={row.games.length}>
                  {row.games.map((game) => (
                    <div
                      key={game.id}
                      className="max-w-52 shrink-0 grow basis-36 snap-start sm:basis-40"
                    >
                      <GameTile game={game} />
                    </div>
                  ))}
                </ScrollRow>
              ))}
            </>
          )}
        </main>
      </div>
    </div>
  );
}
