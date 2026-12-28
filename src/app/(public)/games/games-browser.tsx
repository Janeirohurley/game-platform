"use client";

import Image from "next/image";
import Link from "next/link";
import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import { ChevronLeft, ChevronRight, Search, X } from "lucide-react";

import { BUTTON, BUTTON_YELLOW, FOCUS } from "@/components/arcade-styles";
import {
  availableFilters,
  boxColors,
  buildShelves,
  filterGames,
  SHELVES_FROM,
  type LibraryFilters,
} from "@/lib/games/library";
import {
  CATEGORY_LABELS,
  gameName,
  playersLabel,
  type GameEntry,
} from "@/lib/games/registry";
import { cn } from "cn";

const NO_FILTERS: LibraryFilters = { query: "", category: null, mode: null };

const LILITA = "font-(family-name:--font-lilita)";

/** Every size of a box follows `--box`, its width. Phones show 3.5 boxes. */
const BOX_WIDTH = "[--box:calc((100vw-3.25rem)/3.5)]";
const BOX_SIZE = "h-[calc(var(--box)*1.22)] w-(--box) shrink-0";

function GameBox({
  game,
  open,
  onOpen,
  onClose,
}: {
  game: GameEntry;
  open: boolean;
  onOpen: () => void;
  onClose: () => void;
}) {
  const { box, ink } = boxColors(game);
  const name = gameName(game);
  const live = game.status === "live";

  return (
    <li
      // Touch opens on click instead: the first tap must not start the game.
      onPointerEnter={(event) => event.pointerType === "mouse" && onOpen()}
      onPointerLeave={(event) => event.pointerType === "mouse" && onClose()}
      onClick={onOpen}
      onFocus={onOpen}
      onBlur={onClose}
      style={{ "--color": box, color: ink } as CSSProperties}
      className={cn(
        BOX_SIZE,
        "relative flex snap-start rounded-lg outline-4 outline-offset-6 transition-[translate,outline-color] duration-200 motion-reduce:transition-none",
        open ? "z-10 -translate-y-3 outline-[#ffd54a]" : "outline-transparent",
      )}
    >
      <div
        aria-hidden
        className="w-[9%] bg-[color-mix(in_srgb,var(--color),#000_45%)] [clip-path:polygon(0_5%,100%_0,100%_100%,0_100%)]"
      />

      <div className="relative flex min-w-0 flex-1 flex-col items-center justify-between rounded-r-md bg-(--color) bg-[linear-gradient(135deg,#ffffff38,transparent_45%,#0000001f)] px-[5%] pb-[6%] pt-[7%] shadow-[4px_4px_10px_#14102b55]">
        <h3
          className={cn(
            LILITA,
            "line-clamp-2 max-w-full text-center leading-[1.05] wrap-anywhere",
            name.length > 11
              ? "text-[calc(var(--box)*0.118)]"
              : "text-[calc(var(--box)*0.155)]",
          )}
        >
          {name}
        </h3>

        <div className="relative my-[4%] min-h-0 w-full flex-1">
          {game.art ? (
            <Image
              src={game.art}
              alt=""
              fill
              sizes="180px"
              className="object-contain"
            />
          ) : (
            <span
              aria-hidden
              className={cn(
                LILITA,
                "grid h-full place-items-center text-[calc(var(--box)*0.36)] leading-none opacity-45",
              )}
            >
              {game.icon ?? name.slice(0, 2).toUpperCase()}
            </span>
          )}
        </div>

        <p className="w-full whitespace-nowrap rounded-full bg-[#14102b]/75 py-[2.5%] text-center text-[max(10.5px,calc(var(--box)*0.072))] font-medium leading-tight text-white">
          {live ? playersLabel(game) : "Bientôt"}
        </p>
      </div>

      {live && (
        <Link
          href={`/games/${game.slug}`}
          aria-label={`Jouer : ${name}`}
          className={cn(
            "absolute inset-0 flex items-end pb-[7%] pl-[13%] pr-[4%] outline-none transition-opacity motion-reduce:transition-none",
            // The whole raised box is the button.
            open ? "opacity-100" : "pointer-events-none opacity-0",
          )}
        >
          <span
            className={cn(
              BUTTON,
              BUTTON_YELLOW,
              "h-[calc(var(--box)*0.25)] w-full rounded-[calc(var(--box)*0.08)] text-[calc(var(--box)*0.125)] shadow-[0_4px_0_#b87c00]",
            )}
          >
            Jouer
          </span>
        </Link>
      )}
    </li>
  );
}

function Plank({ children }: { children?: ReactNode }) {
  return (
    <div className="border-b-[14px] border-[#4a2614] bg-linear-to-b from-[#a4663a] to-[#7b4727] md:rounded-sm">
      <div className="flex min-h-11 items-center gap-6 px-6 text-[#ffe6c4] md:px-7">
        {children}
      </div>
    </div>
  );
}

function Shelf({
  title,
  count,
  children,
}: {
  title: string;
  count: number;
  children: ReactNode;
}) {
  const trackRef = useRef<HTMLUListElement | null>(null);
  const [atStart, setAtStart] = useState(true);
  const [atEnd, setAtEnd] = useState(true);

  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;

    const sync = () => {
      const overflow = track.scrollWidth - track.clientWidth;
      setAtStart(track.scrollLeft <= 2);
      setAtEnd(track.scrollLeft >= overflow - 2);
    };

    sync();
    track.addEventListener("scroll", sync, { passive: true });
    const observer = new ResizeObserver(sync);
    observer.observe(track);

    return () => {
      track.removeEventListener("scroll", sync);
      observer.disconnect();
    };
  }, [count]);

  const slide = (direction: 1 | -1) => {
    const track = trackRef.current;
    track?.scrollBy({
      left: direction * track.clientWidth * 0.8,
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "auto"
        : "smooth",
    });
  };

  const arrow = cn(
    "grid size-9 place-items-center rounded-full bg-[#14102b]/35 transition-colors hover:bg-[#14102b]/60 disabled:opacity-30",
    FOCUS,
  );

  return (
    // The heading comes first for screen readers, below the boxes on screen.
    <section className="flex flex-col-reverse">
      <Plank>
        <h2 className={cn(LILITA, "text-lg md:text-xl")}>{title}</h2>
        <p className="text-[15px]">
          {count} {count > 1 ? "jeux" : "jeu"}
        </p>

        {(!atStart || !atEnd) && (
          <div className="ml-auto hidden gap-2 md:flex">
            <button
              type="button"
              className={arrow}
              disabled={atStart}
              onClick={() => slide(-1)}
              aria-label={`${title} : jeux précédents`}
            >
              <ChevronLeft aria-hidden className="size-5" />
            </button>
            <button
              type="button"
              className={arrow}
              disabled={atEnd}
              onClick={() => slide(1)}
              aria-label={`${title} : jeux suivants`}
            >
              <ChevronRight aria-hidden className="size-5" />
            </button>
          </div>
        )}
      </Plank>

      {/* The top padding leaves room for the raised box: the track clips. */}
      <ul
        ref={trackRef}
        className="flex snap-x scroll-px-4 gap-2.5 overflow-x-auto px-4 pt-7 [scrollbar-width:none] md:scroll-px-7 md:gap-[min(1.2vw,20px)] md:px-7 [&::-webkit-scrollbar]:hidden"
      >
        {children}
      </ul>
    </section>
  );
}

function Chip({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        "h-10 shrink-0 cursor-pointer rounded-full px-5 text-base font-medium transition-colors",
        active ? "bg-[#ffd54a] text-[#14102b]" : "bg-white/15 hover:bg-white/25",
        FOCUS,
        "focus-visible:outline-offset-2",
      )}
    >
      {children}
    </button>
  );
}

export function GamesBrowser({ games }: { games: GameEntry[] }) {
  const [filters, setFilters] = useState(NO_FILTERS);
  const [openId, setOpenId] = useState<string | null>(null);
  const searchRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "/" || event.metaKey || event.ctrlKey || event.altKey) {
        return;
      }

      const target = event.target as HTMLElement | null;
      if (target?.closest("input, textarea, select, [contenteditable]")) return;

      event.preventDefault();
      searchRef.current?.focus();
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const byCategory = games.length >= SHELVES_FROM;
  const { categories, modes } = availableFilters(games);
  const visible = filterGames(games, filters);
  const { query, category, mode } = filters;
  const untouched = query.trim() === "" && !category && !mode;

  const update = (change: Partial<LibraryFilters>) =>
    setFilters((current) => ({ ...current, ...change }));

  return (
    <div
      className={cn(
        "mx-auto flex w-full max-w-[1520px] flex-1 flex-col pb-10 pt-3 md:px-6 lg:px-11 lg:pt-5",
        BOX_WIDTH,
        byCategory
          ? "md:[--box:clamp(140px,11.5vw,170px)]"
          : "md:[--box:clamp(140px,13.7vw,206px)]",
      )}
    >
      <div className="flex flex-col gap-4 px-5 md:flex-row md:items-start md:justify-between md:px-6">
        <div>
          <h1
            className={cn(
              LILITA,
              "text-[38px] leading-none md:text-[52px] lg:text-[64px]",
            )}
          >
            Choisis ton jeu
          </h1>
          {!byCategory && (
            <p className="mt-3 text-lg text-[#d9d0ff]">
              Prends une boîte sur l’étagère.
            </p>
          )}
        </div>

        <div className="relative w-full md:mt-1 md:w-[min(364px,40vw)]">
          <Search
            aria-hidden
            strokeWidth={3}
            className="pointer-events-none absolute left-4 top-1/2 size-6 -translate-y-1/2 text-[#5d5679]"
          />
          <input
            ref={searchRef}
            type="text"
            role="searchbox"
            aria-label="Chercher un jeu"
            aria-keyshortcuts="/"
            placeholder="Chercher un jeu"
            value={query}
            onChange={(event) => update({ query: event.target.value })}
            className={cn(
              "h-[50px] w-full rounded-full bg-white pl-[52px] pr-12 text-lg text-[#14102b] placeholder:text-[#5d5679]",
              FOCUS,
              "focus-visible:outline-offset-2 focus-visible:outline-[#ffd54a]",
            )}
          />
          {query ? (
            <button
              type="button"
              aria-label="Effacer la recherche"
              onClick={() => {
                update({ query: "" });
                searchRef.current?.focus();
              }}
              className="absolute right-2 top-1/2 grid size-9 -translate-y-1/2 cursor-pointer place-items-center rounded-full text-[#5d5679] hover:bg-[#14102b]/10"
            >
              <X aria-hidden className="size-5" />
            </button>
          ) : (
            <kbd
              aria-hidden
              className="pointer-events-none absolute right-4 top-1/2 hidden -translate-y-1/2 rounded-md border border-[#14102b]/20 px-2 text-sm text-[#5d5679] lg:block"
            >
              /
            </kbd>
          )}
        </div>
      </div>

      {byCategory && (
        <div
          role="group"
          aria-label="Filtrer les jeux"
          className="mt-1 flex items-center gap-2 overflow-x-auto px-5 py-3 [scrollbar-width:none] md:flex-wrap md:px-6 [&::-webkit-scrollbar]:hidden"
        >
          <Chip
            active={!category && !mode}
            onClick={() => update({ category: null, mode: null })}
          >
            Tous
          </Chip>
          {categories.map((id) => (
            <Chip
              key={id}
              active={category === id}
              onClick={() => update({ category: category === id ? null : id })}
            >
              {CATEGORY_LABELS[id]}
            </Chip>
          ))}
          <span aria-hidden className="mx-1 h-6 w-px shrink-0 bg-white/30" />
          {modes.map(({ id, label }) => (
            <Chip
              key={id}
              active={mode === id}
              onClick={() => update({ mode: mode === id ? null : id })}
            >
              {label}
            </Chip>
          ))}
        </div>
      )}

      <p role="status" className="sr-only">
        {!untouched &&
          visible.length > 0 &&
          `${visible.length} ${visible.length > 1 ? "jeux trouvés" : "jeu trouvé"}`}
      </p>

      {visible.length === 0 ? (
        <div role="status" className="m-auto px-6 py-16 text-center">
          <p className={cn(LILITA, "text-3xl")}>Aucun jeu ne correspond</p>
          <p className="mt-3 text-lg text-[#d9d0ff]">
            Essaie un autre mot, ou enlève les filtres.
          </p>
          <button
            type="button"
            onClick={() => setFilters(NO_FILTERS)}
            className={cn(
              BUTTON,
              BUTTON_YELLOW,
              "mx-auto mt-7 h-[58px] cursor-pointer px-8 text-[22px]",
            )}
          >
            Tout afficher
          </button>
        </div>
      ) : (
        <div className="mt-3 flex flex-col gap-3 md:mt-2">
          {buildShelves(visible, byCategory).map((shelf) => (
            <Shelf
              key={shelf.title}
              title={shelf.title}
              count={shelf.games.length}
            >
              {shelf.games.map((game) => (
                <GameBox
                  key={game.id}
                  game={game}
                  open={openId === game.id}
                  onOpen={() => setOpenId(game.id)}
                  onClose={() =>
                    setOpenId((id) => (id === game.id ? null : id))
                  }
                />
              ))}

              {!byCategory && untouched && (
                <li
                  className={cn(
                    BOX_SIZE,
                    "grid place-content-center rounded-lg border-3 border-b-0 border-dashed border-[#ffd54a] text-center",
                  )}
                >
                  <span
                    className={cn(
                      LILITA,
                      "text-[calc(var(--box)*0.14)] text-[#ffd54a]",
                    )}
                  >
                    Bientôt
                  </span>
                  <span className="text-[max(12px,calc(var(--box)*0.08))] text-[#d9d0ff]">
                    d’autres jeux
                  </span>
                </li>
              )}
            </Shelf>
          ))}

          {!byCategory && untouched && (
            <div className="mt-6 md:mt-8">
              <Image
                src="/boxes/pieces.svg"
                alt=""
                width={440}
                height={128}
                className="relative z-10 -mb-3 ml-6 h-[86px] w-auto md:ml-16 md:h-[116px]"
              />
              <Plank>
                <p className="ml-auto text-[15px] md:text-lg">
                  La place des prochains jeux
                </p>
              </Plank>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
