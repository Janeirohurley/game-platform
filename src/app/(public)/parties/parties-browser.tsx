"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ChevronDown, ListFilter, X, Zap } from "lucide-react";

import { ARCADE_FONTS } from "@/components/arcade-fonts";
import { RefusalBanner } from "@/components/realtime/match/refusal-banner";
import { BUTTON, BUTTON_YELLOW, FOCUS } from "@/components/arcade-styles";
import {
  CARD, gamePicture, INK, LILITA, MAUVE, Panel, PARTY_LIST, PartyCard, Pawn,
} from "@/components/parties/party-card";
import { useParties } from "@/components/parties/live-count";
import { choiceLabel, PartyFilters } from "@/components/parties/party-filters";
import { usePartyJoin } from "@/components/parties/use-party-join";
import { FOCUS_CARD, plural } from "@/components/profile/profile-shared";
import { Sheet, SheetClose, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { gameName, onlineGames } from "@/lib/games/registry";
import {
  countWith, filterParties, keepOrder, NO_FILTERS, partiesHref, prepareHref, readFilters,
  SORTS, sortParties, withFilter, type FilterKey, type Filters, type Group, type Party,
} from "@/lib/parties/parties";
import { useServerNow } from "@/lib/parties/use-now";
import type { PartyViewer } from "@/lib/parties/viewer";
import { takeNotice } from "@/lib/realtime/intent";
import { refreshLiveRooms, useLiveRooms } from "@/lib/realtime/live-rooms";
import { rankQuickPlayCandidates } from "@/lib/realtime/quick-play";
import { cn } from "cn";

/** Beyond it, « Voir plus ». */
const PAGE = 30;

const GROUPS: { id: Group; title: string; note: string }[] = [
  { id: "rejoindre", title: "À rejoindre", note: "Il reste de la place" },
  { id: "regarder", title: "À regarder", note: "Table complète" },
];

const ACTIVE: FilterKey[] = ["jeu", "monnaie", "prix", "pays", "temps"];

const YELLOW = cn(BUTTON, BUTTON_YELLOW, "min-h-[46px] rounded-[15px] px-5 text-center leading-[1.1] shadow-[0_5px_0_#b87c00]");
const GLASS = "border-[1.5px] border-white/33";
const LINK = cn("cursor-pointer rounded p-1.5 font-bold text-[#5b3fd0] hover:underline", FOCUS_CARD);
const FILTER_CARD = cn(CARD, "overflow-y-auto");

/** « Ouvrir une table d’Échecs ». */
const ofGame = (slug: string) => {
  const name = choiceLabel("jeu", slug);
  return /^[aeiouéèê]/i.test(name) ? `d’${name}` : `de ${name}`;
};

/** The word of a removable choice, kept on one line with its marks. */
const quoted = (word: string) => `«\u00a0${word}\u00a0»`;

export function PartiesBrowser({ viewer }: { viewer: PartyViewer }) {
  const router = useRouter();
  const search = useSearchParams();
  const { answered, failing, offset, closedGames } = useLiveRooms();

  const now = useServerNow(offset, 5_000);
  const { parties } = useParties();
  const [open, setOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [limit, setLimit] = useState(PAGE);
  /** Raised when the reader comes back to the top: the cards may then move. */
  const [visit, setVisit] = useState(0);

  const asked = readFilters(search);
  // An old link may ask for points while they are closed.
  const filters: Filters =
    asked.monnaie === "points" && !viewer.paidOpen ? { ...asked, monnaie: "", prix: "" } : asked;
  const change = (next: Filters) => {
    setLimit(PAGE);
    setNotice(null);
    window.history.pushState(null, "", partiesHref(next));
  };
  const pick = <K extends keyof Filters>(key: K, value: Filters[K]) => change(withFilter(filters, key, value));
  /** « Montrer » and the order are not in the filters, they stay. */
  const clear = () => change({ ...NO_FILTERS, voir: filters.voir, tri: filters.tri });

  const { play, watch, go, card } = usePartyJoin({
    signedIn: viewer.signedIn,
    parties,
    answered,
    onFree: () => change({ ...NO_FILTERS, voir: "rejoindre", monnaie: "gratuit" }),
  });

  useEffect(() => {
    const text = takeNotice();
    if (text) {
      // Handed over once by the browser storage, it cannot be derived.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setNotice(text);
      void refreshLiveRooms();
    }
    let away = false;
    const onScroll = () => {
      if (window.scrollY > 200) away = true;
      else if (away && window.scrollY < 20) {
        away = false;
        setVisit((count) => count + 1);
      }
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // A card does not move under the finger: the order is frozen until the next
  // choice or the next return to the top.
  const found = filterParties(parties, filters, now);
  const sorted = sortParties(found, filters.tri);
  const view = `${partiesHref(filters)} ${visit}`;
  const [frozen, setFrozen] = useState<{ view: string; ids: string[] }>({ view: "", ids: [] });
  const same = frozen.view === view;
  const list = same ? keepOrder(sorted, frozen.ids) : sorted;
  const fresh = same ? list.filter(({ id }) => !frozen.ids.includes(id)) : list;
  if (answered && (!same || fresh.length > 0)) {
    setFrozen({ view, ids: [...(same ? frozen.ids : []), ...fresh.map(({ id }) => id)] });
  }

  const active = ACTIVE.filter((key) => filters[key]);
  const total = parties.length;
  const count = found.length;
  const nobody = answered && total === 0;
  const phrase = count > 0 ? plural(count, "partie") : "Aucune partie";
  const summary = failing
    ? "Mise à jour impossible, on réessaie."
    : !answered
      ? "On cherche les parties…"
      : nobody
        ? "Personne ne joue en ce moment"
        : active.length > 0 || filters.voir
          ? `${phrase} sur ${total} en direct`
          : `${phrase} en direct, dans tous les jeux`;

  /** A free table, the fullest, in the chosen game or in all of them. */
  const quickPlay = () => {
    const [best] = rankQuickPlayCandidates(
      parties
        .filter(({ game, money }) => money === "gratuit" && (!filters.jeu || game.slug === filters.jeu))
        .map(({ room }) => room),
    );
    const party = parties.find(({ id }) => id === best?.roomId);
    if (!party) router.push(prepareHref({ jeu: filters.jeu || (onlineGames(closedGames)[0]?.slug ?? ""), monnaie: "", prix: "" }));
    else if (viewer.signedIn) go(party.game.slug, { roomId: party.id, mode: "play" });
    else play(party);
  };
  const openHref = filters.jeu ? prepareHref(filters) : "/games";

  const panel = (
    <PartyFilters
      parties={parties}
      filters={filters}
      now={now}
      points={viewer.paidOpen}
      country={viewer.country}
      signedIn={viewer.signedIn}
      onChange={pick}
    />
  );
  const heading = cn(LILITA, "flex-1 text-[26px] leading-[1.1]");
  const eraser = (
    <button type="button" onClick={clear} className={cn(LINK, "text-[14.5px]")}>
      Tout effacer
    </button>
  );
  const tag = cn(
    FOCUS,
    "mt-3 flex h-[34px] cursor-pointer items-center gap-1.5 rounded-full text-sm font-bold focus-visible:outline-offset-2",
  );

  return (
    <div className="mx-auto w-full max-w-[1440px] flex-1 px-3.5 pb-7 md:px-8 min-[1200px]:px-10 min-[1200px]:pt-1.5 min-[1400px]:px-24">
      <div className="flex flex-wrap items-center justify-between gap-3 md:flex-nowrap">
        <div className="min-w-0">
          <h1 className={cn(LILITA, "text-[34px] leading-[1.1] md:text-[46px]")}>Parties</h1>
          <p className="mt-[3px] flex items-center gap-2 text-[15px] text-[#d6cff0] md:text-[17px]">
            <span
              aria-hidden
              className={cn(
                "size-2.5 shrink-0 rounded-full",
                failing || !answered ? "bg-[#9a93b5]" : "bg-[#3fdc8a] motion-safe:animate-pulse",
              )}
            />
            {summary}
          </p>
        </div>
        <div className="flex w-full gap-2.5 md:w-[390px] md:shrink-0 md:gap-3.5">
          <button
            type="button"
            onClick={quickPlay}
            className={cn(FOCUS, GLASS, "flex min-h-[46px] flex-1 cursor-pointer items-center justify-center rounded-[15px] bg-white/11 px-2.5 text-[15.5px] font-bold whitespace-nowrap max-[359px]:px-1 max-[359px]:text-sm transition-colors hover:bg-white/20 motion-reduce:transition-none")}
          >
            <Zap aria-hidden strokeWidth={2.4} className="mr-1.5 size-5 text-[#ffd54a]" />
            Partie rapide
          </button>
          <Link href={openHref} className={cn(YELLOW, "flex-1 px-2.5 text-lg md:text-xl")}>
            Ouvrir une table
          </Link>
        </div>
      </div>

      {notice && (
        <div className="mt-4 -mb-4">
          <RefusalBanner text={notice} onClose={() => setNotice(null)} />
        </div>
      )}

      {nobody ? (
        <Nobody />
      ) : (
        <div className="min-[1200px]:mt-5 min-[1200px]:flex min-[1200px]:items-start min-[1200px]:gap-7">
          <aside
            aria-label="Filtres"
            className={cn(FILTER_CARD, "sticky top-5 hidden max-h-[calc(100vh-40px)] w-[270px] shrink-0 rounded-[24px] px-4 pt-[18px] pb-5 min-[1200px]:block")}
          >
            <div className="flex items-center gap-2">
              <h2 className={heading}>Filtres</h2>
              {eraser}
            </div>
            {panel}
          </aside>

          <div className="min-w-0 flex-1">
            <div className="mt-[18px] flex flex-wrap items-center gap-2.5 md:flex-nowrap min-[1200px]:mt-0">
              <fieldset className="flex h-11 w-full rounded-full bg-[#14102b] p-1 md:h-12 md:w-[400px]">
                <legend className="sr-only">Montrer</legend>
                {(["", "rejoindre", "regarder"] as const).map((id) => (
                  <label
                    key={id}
                    className="relative flex flex-auto cursor-pointer items-center justify-center gap-[7px] rounded-full px-2 text-[14.5px] font-semibold whitespace-nowrap not-has-checked:hover:bg-white/11 has-checked:bg-[#ffd54a] has-checked:font-bold has-checked:text-[#14102b] has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-white has-checked:[&_small]:text-[#6e4a00] max-[359px]:gap-1 max-[359px]:px-1 max-[359px]:text-[13.5px] md:text-base"
                  >
                    <input
                      type="radio"
                      name="voir"
                      checked={filters.voir === id}
                      onChange={() => pick("voir", id)}
                      className="absolute inset-0 cursor-pointer opacity-0"
                    />
                    {id ? choiceLabel("voir", id) : "Toutes"}
                    <small className="text-[13.5px] text-[#d6cff0]">
                      {countWith(parties, filters, now, "voir", id)}
                    </small>
                  </label>
                ))}
              </fieldset>

              <Sheet open={open} onOpenChange={setOpen}>
                <SheetTrigger
                  className={cn(FOCUS, GLASS, "flex h-11 cursor-pointer items-center justify-center gap-2 rounded-full px-4 font-bold focus-visible:outline-offset-2 min-[1200px]:hidden")}
                >
                  <ListFilter aria-hidden strokeWidth={2.4} className="size-5" />
                  Filtres
                  {active.length > 0 && (
                    <b className="min-w-[22px] rounded-full bg-[#ffd54a] text-center text-[13px] leading-[22px] text-[#14102b]">
                      {active.length}
                    </b>
                  )}
                </SheetTrigger>
                <SheetContent
                  side="bottom"
                  showCloseButton={false}
                  overlayClassName="bg-[#1a0f45c4] supports-backdrop-filter:backdrop-blur-none"
                  lang="fr"
                  className={cn(
                    ARCADE_FONTS,
                    FILTER_CARD,
                    "mx-auto block max-h-[88vh] max-w-[560px] rounded-t-[28px] border-0 bg-[#fffdf7] px-[18px] pt-[18px] pb-[calc(20px+env(safe-area-inset-bottom))] text-[15px] text-[#14102b] motion-reduce:transition-none",
                  )}
                >
                  <div className="flex items-center gap-2">
                    <SheetTitle className={cn(heading, "font-normal text-[#14102b]")}>Filtres</SheetTitle>
                    {eraser}
                    <SheetClose
                      aria-label="Fermer"
                      className={cn(INK, "grid size-10 cursor-pointer place-items-center rounded-full hover:bg-[#ece7f7]")}
                    >
                      <X aria-hidden strokeWidth={2.4} className="size-6" />
                    </SheetClose>
                  </div>
                  {panel}
                  <SheetClose className={cn(YELLOW, INK, "mt-[18px] mb-1 min-h-[52px] w-full cursor-pointer text-[21px]")}>
                    {count > 1 ? `Voir les ${phrase}` : count === 1 ? "Voir la partie" : "Aucune partie"}
                  </SheetClose>
                </SheetContent>
              </Sheet>

              <span className={cn(GLASS, "relative flex h-11 min-w-0 flex-1 items-center rounded-full focus-within:outline-3 focus-within:outline-offset-2 md:ml-auto md:w-60 md:flex-none")}>
                <select
                  aria-label="Trier"
                  value={filters.tri}
                  onChange={(event) => pick("tri", event.target.value as Filters["tri"])}
                  className="size-full cursor-pointer appearance-none truncate bg-transparent pr-9 pl-[13px] text-[14.5px] font-semibold outline-none [&>option]:text-[#14102b]"
                >
                  {SORTS.map(({ id, label }) => (
                    <option key={id} value={id}>
                      {label}
                    </option>
                  ))}
                </select>
                <ChevronDown aria-hidden strokeWidth={2.4} className="pointer-events-none absolute right-2.5 size-5" />
              </span>
            </div>

            {active.length > 0 && (
              <div role="group" aria-label="Choix actifs" className="flex flex-wrap gap-2">
                {active.map((key) => (
                  <button
                    key={key}
                    type="button"
                    aria-label={`Enlever ${choiceLabel(key, filters[key])}`}
                    onClick={() => pick(key, "")}
                    className={cn(tag, "bg-white/17 pr-[9px] pl-3.5 hover:bg-white/27")}
                  >
                    {choiceLabel(key, filters[key])}
                    <X aria-hidden strokeWidth={3} className="size-4" />
                  </button>
                ))}
                {active.length > 1 && (
                  <button type="button" onClick={clear} className={cn(tag, "px-2 text-[#ffd54a] hover:underline")}>
                    Tout effacer
                  </button>
                )}
              </div>
            )}

            <p role="status" className="sr-only">
              {answered && phrase}
            </p>

            {!answered ? (
              failing ? (
                <Panel>
                  <p>Mise à jour impossible, on réessaie.</p>
                  <button
                    type="button"
                    onClick={() => void refreshLiveRooms()}
                    className={cn(YELLOW, INK, "mx-auto mt-4 cursor-pointer text-xl")}
                  >
                    Réessayer
                  </button>
                </Panel>
              ) : (
                <ul aria-hidden className={cn(PARTY_LIST, "mt-5")}>
                  {[0, 1, 2].map((id) => (
                    <li key={id} className="h-[196px] rounded-[20px] bg-white/15 motion-safe:animate-pulse lg:h-[100px]" />
                  ))}
                </ul>
              )
            ) : count === 0 ? (
              <NothingFound
                parties={parties}
                filters={filters}
                now={now}
                openHref={openHref}
                onRemove={(key) => pick(key, "")}
              />
            ) : (
              GROUPS.map(({ id, title, note }) => {
                const shown = list.slice(0, limit).filter(({ group }) => group === id);
                return (
                  shown.length > 0 && (
                    <section key={id} aria-labelledby={`parties-${id}`}>
                      <h2 id={`parties-${id}`} className="mt-5 mb-2.5 flex items-baseline gap-2.5 leading-[1.1]">
                        <span className={cn(LILITA, "text-[23px]")}>{title}</span>
                        <span className="text-sm text-[#d6cff0]">{note}</span>
                      </h2>
                      <ul className={PARTY_LIST}>
                        {shown.map((party) => (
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
                    </section>
                  )
                );
              })
            )}
            {list.length > limit && (
              <button
                type="button"
                onClick={() => setLimit(limit + PAGE)}
                className={cn(YELLOW, "mx-auto mt-6 cursor-pointer px-8 text-xl")}
              >
                Voir plus
              </button>
            )}
          </div>
        </div>
      )}
      {card}
    </div>
  );
}

/** Only the choices whose removal really shows something. */
function NothingFound({
  parties,
  filters,
  now,
  openHref,
  onRemove,
}: {
  parties: readonly Party[];
  filters: Filters;
  now: number;
  openHref: string;
  onRemove: (key: FilterKey) => void;
}) {
  const ways = (["voir", ...ACTIVE] as FilterKey[])
    .filter((key) => filters[key])
    .map((key) => ({ key, count: countWith(parties, filters, now, key, "") }))
    .filter(({ count }) => count > 0);
  return (
    <Panel>
      <h2 className={cn(LILITA, "text-[26px] leading-[1.1] md:text-[34px]")}>Aucune partie pour ces choix</h2>
      <p className="mt-[5px] text-[#6b6380]">Enlève un choix, ou ouvre la table que tu cherches.</p>
      <div className="my-[18px] flex flex-col gap-3 md:my-[22px] md:flex-row md:flex-wrap md:justify-center">
        {ways.map(({ key, count }) => (
          <button
            key={key}
            type="button"
            onClick={() => onRemove(key)}
            className={cn(MAUVE, INK, "min-h-[46px] rounded-[15px] px-5 text-[15.5px]")}
          >
            {`Enlever ${quoted(choiceLabel(key, filters[key]))}\u00a0: ${plural(count, "partie")}`}
          </button>
        ))}
      </div>
      <Link href={openHref} className={cn(YELLOW, INK, "text-xl md:mx-auto md:w-[280px]")}>
        Ouvrir une table{filters.jeu && ` ${ofGame(filters.jeu)}`}
      </Link>
    </Panel>
  );
}

function Nobody() {
  const online = onlineGames(useLiveRooms().closedGames);
  return (
    <Panel>
      <span aria-hidden className="mb-3.5 flex items-end justify-center gap-2">
        <Pawn index={0} className="h-[58px]" />
        {[1, 2, 3].map((id) => (
          <i key={id} className="mb-[5px] size-9 rounded-full border-3 border-dashed border-[#b3a9cf]" />
        ))}
      </span>
      <h2 className={cn(LILITA, "text-[26px] leading-[1.1] md:text-[34px]")}>Ouvre la première table</h2>
      <p className="mt-[5px] text-[#6b6380]">
        Les autres la verront ici tout de suite, avec le lien pour te rejoindre.
      </p>
      <ul className="mt-[18px] mb-2.5 flex flex-wrap justify-center gap-2.5">
        {online.map((game) => (
          <li key={game.id}>
            <Link
              href={prepareHref({ jeu: game.slug, monnaie: "", prix: "" })}
              className={cn(INK, "block w-[86px] rounded-2xl bg-[#f1edfb] px-1 py-2.5 text-[14.5px] font-bold hover:bg-[#ece7f7] md:w-[104px] md:px-1.5 md:py-3.5")}
            >
              {gamePicture(game.id, "mx-auto mb-1.5 w-12 md:w-[60px]")}
              {gameName(game)}
            </Link>
          </li>
        ))}
      </ul>
      <Link href={online.some(({ slug }) => slug === "ludo") ? "/games/ludo/prepare?mode=solo" : "/games"} className={cn(LINK, "inline-block p-2")}>
        Jouer contre l’ordinateur en attendant
      </Link>
    </Panel>
  );
}
