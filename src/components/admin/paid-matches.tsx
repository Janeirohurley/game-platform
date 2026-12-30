import Link from "next/link";

import { formatDate } from "@/lib/admin/format";
import { getPaidFigures, getPaidWatch, listPaidMatches, type PaidState } from "@/lib/admin/paid-queries";
import { hrefWith, readParams, type RawParams } from "@/lib/admin/url-params";
import { cn } from "cn";
import { AdminIcon } from "./icons";
import { Tabs } from "./settings-tabs";
import {
  BUTTON_MAUVE,
  count,
  Counter,
  FOCUS,
  GameIcon,
  gameLabel,
  LINK,
  List,
  NameLines,
  NoResult,
  PageHeader,
  Pager,
  Pill,
  SMALL,
  TALL,
  type Tone,
} from "./ui";

const PAGE_SIZE = 20;
const PATH = "/admin/matches/payantes";
const VIEWS = ["en-cours", "rendues", "a-regarder"] as const;

const STATES: Record<PaidState, { label: string; tone: Tone }> = {
  waiting: { label: "En attente", tone: "yellow" },
  playing: { label: "En cours", tone: "mauve" },
  paid: { label: "Versée", tone: "green" },
  back: { label: "Rendue", tone: "blue" },
};

export const PaidMatchState = ({ state }: { state: PaidState }) => (
  <Pill tone={STATES[state].tone}>{STATES[state].label}</Pill>
);

/** The view of the address, and the address of the list with it. */
export async function paidView(searchParams: RawParams) {
  const { page, oneOf } = await readParams(searchParams);
  const view = oneOf("vue", VIEWS);
  return { page, view, href: (to = page, path = PATH) => hrefWith(path, { vue: view, page: to }) };
}

/** Every paid match, the last one first. */
export async function PaidMatches({ searchParams }: { searchParams: RawParams }) {
  const { page, view, href } = await paidView(searchParams);
  const figures = await getPaidFigures();
  const watch = await getPaidWatch(figures.wrong);
  const { rows, total } = await listPaidMatches({
    page,
    pageSize: PAGE_SIZE,
    state: view === "en-cours" ? "playing" : view === "rendues" ? "back" : undefined,
    ids: view === "a-regarder" ? [...watch.keys()] : undefined,
  });
  type Match = (typeof rows)[number];

  const detail = ({ id }: Match) => href(page, `${PATH}/${id}`);
  const right = figures.wrong.length === 0;
  const reasons = ({ id }: Match) => watch.get(id)?.join(", ");

  return (
    <>
      <PageHeader title="Parties payantes" subtitle="Les entrées, les cagnottes et ce qui a été versé.">
        <Link href="/admin/matches" className={cn(BUTTON_MAUVE, TALL, "lg:mt-1")}>
          Parties finies
        </Link>
      </PageHeader>

      <div className="mb-3 grid grid-cols-2 gap-2 lg:mb-4 lg:grid-cols-4 lg:gap-4">
        <Counter label="Points dans les cagnottes" value={count(figures.inPots)} />
        <Counter label="Versés aujourd’hui" value={count(figures.paid)} />
        <Counter label="Rendus aujourd’hui" value={count(figures.back)} />
        <Counter
          label="Entrées moins sorties"
          value={<span className={cn(!right && "text-[#a92318]")}>{count(figures.gap)}</span>}
          className={cn(!right && "border-[#e23a2b] bg-[#fde8e5]")}
        >
          {right ? (
            <span className="inline-flex items-center gap-1.5 font-bold text-[#0a7540]">
              <AdminIcon name="done" className="size-4" />
              Tout est juste
            </span>
          ) : (
            <Link href={`${PATH}?vue=a-regarder`} className={cn(LINK, "text-[#a92318]")}>
              Voir {figures.wrong.length > 1 ? `les ${figures.wrong.length} parties` : "la partie"}
            </Link>
          )}
        </Counter>
      </div>

      <Tabs
        label="État"
        className="lg:w-[560px]"
        tabs={[
          { label: "Toutes", href: PATH, current: !view },
          { label: "En cours", href: `${PATH}?vue=en-cours`, current: view === "en-cours" },
          { label: "Rendues", href: `${PATH}?vue=rendues`, current: view === "rendues" },
          { label: "À regarder", href: `${PATH}?vue=a-regarder`, current: view === "a-regarder", count: watch.size },
        ]}
      />

      {rows.length === 0 ? (
        <NoResult
          filtered={false}
          clearHref={PATH}
          icon="matches"
          title={view === "a-regarder" ? "Rien à regarder" : "Aucune partie"}
        >
          {view === "a-regarder"
            ? "Les versements ratés et les habitudes étranges de deux joueurs arrivent ici."
            : "Une partie payante arrive ici dès que sa table est ouverte."}
        </NoResult>
      ) : (
        <>
          <List
            label="Parties payantes"
            rows={rows}
            rowKey={({ id }) => id}
            columns={[
              {
                title: "Partie",
                className: "w-[30%]",
                cell: (match) => (
                  <span className="flex items-center gap-2.5">
                    <GameIcon game={match.gameId} />
                    <NameLines name={gameLabel(match.gameId)}>
                      N° {count(match.number)}, {formatDate(match.createdAt)}
                    </NameLines>
                  </span>
                ),
              },
              {
                title: "Entrée",
                className: "tabular-nums",
                cell: (match) => `${match.players} × ${count(match.entry)}`,
              },
              { title: "Cagnotte", className: "font-bold tabular-nums", cell: (match) => count(match.pot) },
              {
                title: "État",
                className: "w-[30%]",
                cell: (match) => (
                  <>
                    <PaidMatchState state={match.state} />
                    <Watched text={reasons(match)} />
                  </>
                ),
              },
              {
                title: "",
                className: "w-24 text-right",
                cell: (match) => (
                  <Link
                    href={detail(match)}
                    scroll={false}
                    aria-label={`Détail de la partie n° ${match.number}`}
                    className={cn(BUTTON_MAUVE, SMALL)}
                  >
                    Détail
                  </Link>
                ),
              },
            ]}
            block={(match) => (
              <Link href={detail(match)} scroll={false} className={cn("flex min-h-[66px] items-center gap-3 rounded-lg py-2", FOCUS)}>
                <GameIcon game={match.gameId} />
                <span className="min-w-0 flex-1">
                  <NameLines name={gameLabel(match.gameId)}>
                    N° {count(match.number)}, {formatDate(match.createdAt)}
                  </NameLines>
                  <Watched text={reasons(match)} />
                </span>
                <span className="flex flex-col items-end gap-0.5">
                  <strong className="tabular-nums">{count(match.pot)}</strong>
                  <PaidMatchState state={match.state} />
                </span>
              </Link>
            )}
          />
          <Pager page={page} pageSize={PAGE_SIZE} total={total} href={href} />
        </>
      )}
    </>
  );
}

function Watched({ text }: { text?: string }) {
  if (!text) return null;
  return (
    <span className="mt-1 flex items-start gap-1.5 text-[13.5px] leading-[18px] font-bold text-[#a92318]">
      <AdminIcon name="warning" className="size-4 shrink-0" />
      {text}
    </span>
  );
}
