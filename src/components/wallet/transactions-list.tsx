"use client";

import { useEffect, useState } from "react";
import { ChevronDown, ChevronLeft, ChevronRight, Search } from "lucide-react";

import { ARCADE_FONTS } from "@/components/arcade-fonts";
import { BUTTON, BUTTON_YELLOW, FOCUS } from "@/components/arcade-styles";
import { NoCoins } from "@/components/coins";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { walletApi, type TransactionListResponse } from "@/lib/wallet/api-client";
import { cn } from "cn";
import {
  BUTTON_ROUND,
  CARD,
  errorText,
  formatDate,
  KindIcon,
  kindLabel,
  kindOf,
  LILITA,
  LINES,
  matchText,
  matchTitle,
  Pill,
  signedPoints,
  STATUSES,
  statusOf,
  TONE_TEXT,
  TYPES,
} from "./wallet-shared";

/** As many lines as the card shows without scrolling. */
const PAGE_SIZE = 6;

const STATUS_LABELS = Object.fromEntries(
  Object.entries(STATUSES).map(([value, { label }]) => [value, label]),
);

function Filter({
  label,
  all,
  values,
  value,
  onChange,
}: {
  label: string;
  all: string;
  values: Record<string, string>;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={`${label} : ${values[value] ?? all}`}
        className={cn(
          "flex h-[42px] min-w-0 flex-1 cursor-pointer items-center justify-between gap-2 rounded-full bg-[#fffdf7] px-[18px] text-sm font-semibold text-[#14102b] xl:h-[46px] xl:w-[186px] xl:flex-none xl:text-base",
          FOCUS,
        )}
      >
        <span className="truncate">{values[value] ?? all}</span>
        <ChevronDown className="size-5 shrink-0 text-[#6b6380]" aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="start"
        sideOffset={8}
        className={cn(ARCADE_FONTS, "w-56 rounded-2xl bg-white p-2 text-[#14102b]")}
      >
        <DropdownMenuRadioGroup value={value} onValueChange={onChange}>
          {Object.entries({ "": all, ...values }).map(([id, name]) => (
            <DropdownMenuRadioItem
              key={id}
              value={id}
              closeOnClick
              className="min-h-11 cursor-pointer rounded-xl px-3 text-base font-medium text-[#14102b] focus:bg-[#ffd54a] focus:text-[#14102b]"
            >
              {name}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/**
 * The history, page by page. What is shown remembers the question it answers:
 * the old lines stay in place while the next ones arrive.
 */
export function TransactionsList({
  refreshToken,
  initial,
  onOpen,
  onBuy,
}: {
  /** Changes after a refresh or a new request: the page is asked again. */
  refreshToken: number;
  initial: TransactionListResponse;
  onOpen: (id: string) => void;
  onBuy: () => void;
}) {
  const [type, setType] = useState("");
  const [status, setStatus] = useState("");
  const [typed, setTyped] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);

  const question = JSON.stringify({ page, type, status, search, refreshToken });
  const [answer, setAnswer] = useState({ question: "", result: initial });
  const [failure, setFailure] = useState({ question: "", text: "" });

  useEffect(() => {
    if (typed.trim() === search) return;
    const timer = setTimeout(() => {
      setSearch(typed.trim());
      setPage(1);
    }, 350);
    return () => clearTimeout(timer);
  }, [typed, search]);

  useEffect(() => {
    let stale = false;
    walletApi
      .transactions({ page, pageSize: PAGE_SIZE, type, status, search })
      .then(
        (result) => !stale && setAnswer({ question, result }),
        (reason) => !stale && setFailure({ question, text: errorText(reason) }),
      );
    return () => {
      stale = true;
    };
  }, [page, type, status, search, question]);

  const { rows, total, totalPages } = answer.result;
  const error = failure.question === question ? failure.text : null;
  const loading = answer.question !== question && !error;
  const filtered = Boolean(type || status || search);

  const pick = (set: (value: string) => void) => (value: string) => {
    set(value);
    setPage(1);
  };
  const clear = () => {
    setType("");
    setStatus("");
    setTyped("");
    setSearch("");
    setPage(1);
  };

  const turn = (step: number, label: string, Icon: typeof ChevronLeft) => (
    <button
      type="button"
      aria-label={label}
      disabled={loading || page + step < 1 || page + step > totalPages}
      onClick={() => setPage(page + step)}
      className={cn(BUTTON_ROUND, "size-[45px] lg:size-12")}
    >
      <Icon className="size-5 lg:size-6" strokeWidth={2.5} aria-hidden="true" />
    </button>
  );

  return (
    <div>
      {/* On a wide screen, beside the tabs. */}
      <div className="flex flex-wrap gap-2.5 xl:absolute xl:top-[3px] xl:right-0 xl:w-[calc(100%-568px)] xl:flex-nowrap xl:gap-3">
        <label className="relative w-full xl:order-last xl:w-auto xl:min-w-0 xl:flex-1">
          <span className="sr-only">Chercher un mouvement par son numéro</span>
          <Search
            className="pointer-events-none absolute top-1/2 left-3.5 size-5 -translate-y-1/2 text-[#6b6380]"
            strokeWidth={2.4}
            aria-hidden="true"
          />
          <input
            type="search"
            value={typed}
            maxLength={120}
            onChange={(event) => setTyped(event.target.value)}
            placeholder="Chercher un numéro"
            className={cn(
              "h-11 w-full rounded-full bg-[#fffdf7] pr-4 pl-11 text-base text-[#14102b] placeholder:text-[15px] placeholder:text-[#7d7594] xl:h-[46px] xl:pl-12 xl:placeholder:text-[17px]",
              FOCUS,
            )}
          />
        </label>
        <Filter
          label="Type"
          all="Tous les types"
          values={TYPES}
          value={type}
          onChange={pick(setType)}
        />
        <Filter
          label="État"
          all="Tous les états"
          values={STATUS_LABELS}
          value={status}
          onChange={pick(setStatus)}
        />
      </div>

      <div
        className={cn(CARD, "mt-[18px] px-4 lg:mt-6 xl:mt-0")}
        aria-busy={loading}
      >
        <p role="status" className="sr-only">
          {loading ? "On cherche tes mouvements…" : ""}
        </p>
        {error && (
          <p role="alert" className="pt-5 font-semibold text-[#a51d12]">
            {error}
          </p>
        )}

        {rows.length > 0 ? (
          <ul
            className={cn(
              LINES,
              "py-[9px] transition-opacity motion-reduce:transition-none",
              (loading || error) && "opacity-55",
            )}
          >
            {rows.map((tx) => {
              const delta = tx.walletDeltaMinor;
              const { label, tone } = tx.match?.kept && tx.type === "stake"
                ? ({ label: "Gardé", tone: "wait" } as const)
                : statusOf(tx.status);
              return (
                <li key={tx.id}>
                  <button
                    type="button"
                    onClick={() => onOpen(tx.id)}
                    className="flex min-h-[69px] w-full cursor-pointer items-center gap-3 rounded-xl px-0.5 text-left outline-[#5b3fd0] transition-colors hover:bg-[#f6f2ff] focus-visible:outline-3 lg:min-h-20 lg:gap-[18px] lg:px-1 motion-reduce:transition-none"
                  >
                    <KindIcon kind={kindOf(tx.type, delta, tx.metadata)} className="size-9 lg:size-11" />
                    <span className="min-w-0 flex-1">
                      <span className="block text-base leading-5 font-bold lg:text-[18px] lg:leading-6">
                        {tx.match
                          ? matchTitle(tx.type, tx.match)
                          : kindLabel(tx.type, delta, tx.metadata)}
                      </span>
                      <span className="line-clamp-2 text-[13px] leading-5 text-[#6b6380] lg:text-[15px] lg:leading-6">
                        {formatDate(tx.createdAt)}
                        {tx.match && `. ${matchText(tx.type, tx.match)}`}
                      </span>
                    </span>
                    <span className="flex flex-col items-end lg:flex-row lg:items-center">
                      <span
                        className={cn(
                          LILITA,
                          "text-[19px] leading-[22px] lg:text-[25px]",
                          delta > 0 && "text-[#0b7a41]",
                        )}
                      >
                        {signedPoints(delta)}
                      </span>
                      <span className="ml-2.5 w-[44px] text-[15px] text-[#6b6380] max-lg:hidden">
                        {Math.abs(delta) < 2 ? "point" : "points"}
                      </span>
                      <span
                        className={cn(
                          "text-[13px] leading-[18px] font-bold lg:hidden",
                          TONE_TEXT[tone],
                        )}
                      >
                        {label}
                      </span>
                      <span className="flex w-[156px] justify-end max-lg:hidden">
                        <Pill tone={tone}>{label}</Pill>
                      </span>
                      <ChevronRight
                        className="ml-[18px] size-6 text-[#6b6380] max-lg:hidden"
                        aria-hidden="true"
                      />
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        ) : (
          !error && (
            <div className="flex min-h-[300px] flex-col items-center px-4 pt-[62px] pb-10 text-center lg:min-h-[480px] lg:pt-[106px]">
              <NoCoins className="w-[186px] lg:w-[294px]" />
              <h2 className={cn(LILITA, "mt-[26px] text-[26px] leading-none lg:mt-[48px] lg:text-[40px]")}>
                {loading
                  ? "Un instant…"
                  : filtered
                    ? "Rien avec ces filtres"
                    : "Rien pour le moment"}
              </h2>
              {!loading && !filtered && (
                <p className="mt-2 max-w-[250px] text-[15px] leading-[22px] text-[#6b6380] lg:mt-4 lg:max-w-none lg:text-[19px]">
                  Tes achats, tes entrées et tes retraits apparaîtront ici.
                </p>
              )}
              {!loading && (
                <button
                  type="button"
                  onClick={filtered ? clear : onBuy}
                  className={cn(
                    BUTTON,
                    BUTTON_YELLOW,
                    "mt-5 h-[54px] cursor-pointer px-8 text-[22px] focus-visible:outline-[#5b3fd0] lg:mt-8 lg:h-[60px] lg:text-[25px]",
                    // The phone drawing has no button here: the tab is just above.
                    !filtered && "max-lg:hidden",
                  )}
                >
                  {filtered ? "Tout afficher" : "Acheter des points"}
                </button>
              )}
            </div>
          )
        )}
      </div>

      {rows.some(({ match, type }) => match?.kept && type === "stake") && (
        <p className="mt-3.5 px-[5px] text-sm text-[#d6cff0] lg:text-[15.5px]">
          « Gardé » : la partie n’a pas commencé. Tu peux encore reprendre ces points.
        </p>
      )}

      {rows.length > 0 && (
        <div className="mt-[26px] flex items-center justify-between px-[5px] text-[15px] lg:px-1 lg:text-[17px]">
          <p className={cn("text-[#cfc4f3]", totalPages > 1 && "max-lg:hidden")}>
            {total} {total < 2 ? "mouvement" : "mouvements"}
          </p>
          {totalPages > 1 && (
            <nav
              aria-label="Pages de l’historique"
              className="flex items-center justify-between gap-5 font-semibold max-lg:w-full"
            >
              {turn(-1, "Page précédente", ChevronLeft)}
              <span>
                Page {page} sur {totalPages}
              </span>
              {turn(1, "Page suivante", ChevronRight)}
            </nav>
          )}
        </div>
      )}
    </div>
  );
}
