"use client";

import { useState, type ReactNode } from "react";

import { wide } from "@/components/wallet/wallet-shared";
import { niceStep } from "@/lib/admin/format";
import { formatMoney, minorToMajorString } from "@/lib/wallet/money";
import { cn } from "cn";
import { CashWindow } from "./cash-window";
import { AdminIcon } from "./icons";
import { SiteTabs, Sums } from "./site-tabs";
import { BLOCK, BUTTON_YELLOW, Chips, Counter, ExportLink, LILITA, List, NameLines, PageHeader, TALL, TITLE } from "./ui";

export interface CashLine {
  id: string;
  /** « Vente à Aline », « Retrait payé à Kevin », « Hébergement du site » */
  title: string;
  text: string;
  /** Positive: money came in. */
  amount: number;
  currency: string;
  /** In the currency of the site: a line in another one does not change it. */
  after: number;
}

export interface ComptaData {
  currency: string;
  exportHref: string;
  /** Some lines or withdrawals are in another currency, and left out of every sum. */
  otherCurrency: boolean;
  /** `since`: the day of the first line, when the period cannot start before it. */
  period: { label: string; since: string | null; chips: { label: string; href: string; open: boolean }[] };
  /** During the period. */
  incoming: number;
  outgoing: number;
  /** Incoming, minus outgoing, minus what is owed to the players in more. */
  result: number;
  /** The same result, worked out by cause: they must add up to `result`. */
  causes: { sales: number; rake: number; gifts: number; expenses: number; agents: number; others: number };
  /** At the end of the period: the money there is, and what the players could withdraw. */
  cash: number;
  due: number;
  days: { label: string; result: number }[];
  lines: CashLine[];
}

export function ComptaView({ data, children }: { data: ComptaData; children?: ReactNode }) {
  const [open, setOpen] = useState(false);
  const size = (value: number, currency = data.currency) => wide(formatMoney(Math.abs(value), currency));
  const money = (value: number) => `${value < 0 ? "−" : ""}${size(value)}`;
  const signed = (value: number, currency?: string) => `${value > 0 ? "+" : value < 0 ? "−" : ""}${size(value, currency)}`;
  const { result, causes } = data;
  const explained = causes.sales + causes.rake + causes.gifts + causes.expenses + causes.agents + causes.others;
  const [word, look] = result > 0 ? ["Gain", "bg-[#e2f5ea] text-[#0a7540]"] : result < 0 ? ["Perte", "bg-[#fde8e5] text-[#a92318]"] : ["Ni gain ni perte", "bg-[#ece7f7] text-[#3b2798]"];
  const enough = data.cash >= data.due;
  const amount = (row: CashLine) => <strong className={cn("whitespace-nowrap tabular-nums", row.amount > 0 && "text-[#0a7540]")}>{signed(row.amount, row.currency)}</strong>;

  return (
    <>
      <PageHeader title="Compte du site" subtitle="L’argent qui entre, l’argent qui sort, et ce que le site gagne ou perd.">
        <span className="mt-1 flex items-start gap-2 max-lg:w-full">
          <button type="button" onClick={() => setOpen(true)} className={cn(BUTTON_YELLOW, TALL, "max-lg:flex-1")}>
            <AdminIcon name="add" />
            Noter une ligne
          </button>
          <ExportLink href={data.exportHref} />
        </span>
      </PageHeader>
      <SiteTabs open="compta" />
      <Chips label="Période" chips={data.period.chips} />

      <div className="mt-2 mb-2 grid gap-2 lg:mt-3 lg:mb-4 lg:grid-cols-2 lg:gap-4">
        <section className={cn(BLOCK, "flex min-w-0 flex-col px-4 py-3 lg:px-[19px]")}>
          <h2 className={TITLE}>Résultat</h2>
          <div className={cn("mt-2 mb-1 flex flex-1 flex-col justify-center rounded-[14px] px-4 py-3", look)}>
            <p className="text-[15px] leading-5 font-bold">
              {word}, {data.period.label}
            </p>
            <p className={cn(LILITA, "text-[34px] leading-10 tabular-nums lg:text-[44px] lg:leading-[54px]")}>{signed(result)}</p>
            <p className="text-sm leading-5 font-medium">
              Après avoir mis de côté l’argent des joueurs.{data.period.since && ` Compté depuis le ${data.period.since}, le premier jour noté.`}
            </p>
          </div>
        </section>
        <Sums
          title="D’où vient ce résultat"
          lines={[
            ["Ventes, écart entre achat et rachat", signed(causes.sales)],
            ["Part du site sur les parties", signed(causes.rake)],
            ["Cadeaux et parrainage", signed(causes.gifts)],
            ...(causes.agents ? [["Agents", signed(causes.agents)] as [string, string]] : []),
            ["Dépenses", signed(causes.expenses)],
            ...(causes.others ? [["Autres lignes", signed(causes.others)] as [string, string]] : []),
          ]}
          total={[explained === result ? word : "Total des causes", signed(explained)]}
        />
      </div>
      {explained !== result && (
        <Note bad>{`Les deux calculs du résultat ne sont pas égaux : ${size(result - explained)} d’écart. Ne te fie pas à ce résultat avant d’avoir trouvé pourquoi.`}</Note>
      )}
      {data.otherCurrency && (
        <Note bad>{`Des lignes ou des retraits sont dans une autre monnaie que ${data.currency} : ils ne sont pas comptés dans ces nombres.`}</Note>
      )}
      <div className="mb-2.5 grid grid-cols-2 gap-2 lg:mb-3 lg:gap-4 xl:grid-cols-4">
        <Counter label="Entrées" value={<Money text={money(data.incoming)} />} />
        <Counter label="Sorties" value={<Money text={money(data.outgoing)} />} />
        <Counter label="En caisse" value={<Money text={money(data.cash)} />} />
        <Counter label="Argent des joueurs" value={<Money text={money(data.due)} />} />
      </div>
      <Note bad={!enough}>
        {enough
          ? `Si tous les joueurs retiraient aujourd’hui, tu pourrais les payer. Il te resterait ${money(data.cash - data.due)}.`
          : `Si tous les joueurs retiraient aujourd’hui, il te manquerait ${money(data.due - data.cash)}.`}
      </Note>

      <section className={cn(BLOCK, "mb-5 min-w-0 px-4 pt-3 pb-4 lg:mb-6 lg:px-[19px] lg:pt-[15px]")}>
        <h2 className={TITLE}>Le résultat jour après jour</h2>
        <ResultChart days={data.days} currency={data.currency} money={signed} />
      </section>

      <h2 className={cn(TITLE, "mb-2 px-1 lg:px-0")}>Entrées et sorties</h2>
      <List
        label="Entrées et sorties d’argent"
        rows={data.lines}
        rowKey={({ id }) => id}
        columns={[
          { title: "Quoi", cell: (row) => <NameLines name={row.title}>{row.text}</NameLines> },
          { title: "Entrée", className: "w-[17%] text-right", cell: (row) => row.amount > 0 && amount(row) },
          { title: "Sortie", className: "w-[17%] text-right", cell: (row) => row.amount < 0 && amount(row) },
          { title: "En caisse après", className: "w-[19%] text-right tabular-nums", cell: (row) => money(row.after) },
        ]}
        block={(row) => (
          <span className="flex min-h-[66px] items-center gap-3 py-2">
            <NameLines name={row.title}>{row.text}</NameLines>
            <span className="flex flex-col items-end">
              {amount(row)}
              <span className="text-[13px] text-[#6b6380] tabular-nums">caisse {money(row.after)}</span>
            </span>
          </span>
        )}
      />
      {children}
      {open && <CashWindow currency={data.currency} onClose={() => setOpen(false)} />}
    </>
  );
}

const Money = ({ text }: { text: string }) => <span className="text-[19px] leading-7 lg:text-[23px]">{text}</span>;

const Note = ({ bad, children }: { bad?: boolean; children: ReactNode }) => (
  <p className={cn("mb-3 flex items-start gap-1.5 px-1 text-[15px] leading-5 font-bold lg:mb-4", bad ? "text-[#a92318]" : "text-[#0a7540]")}>
    <AdminIcon name={bad ? "warning" : "done"} className="size-[18px] shrink-0" />
    <span className="min-w-0">{children}</span>
  </p>
);

/** One line above or below zero: up is better. The mouse, a finger or the arrows read a day. */
function ResultChart({ days, currency, money }: { days: ComptaData["days"]; currency: string; money: (value: number) => string }) {
  const [day, setDay] = useState<number | null>(null);
  const values = days.map(({ result }) => result);
  const last = days.length - 1;
  const step = niceStep(Math.max(...values, 0) - Math.min(...values, 0));
  const top = Math.ceil(Math.max(...values, 0) / step) * step || step;
  const low = Math.floor(Math.min(...values, 0) / step) * step;
  const ticks = Array.from({ length: Math.round((top - low) / step) + 1 }, (_, index) => low + index * step);
  const x = (index: number) => (last === 0 ? 50 : (index / last) * 100);
  const y = (value: number) => ((top - value) / (top - low)) * 100;
  // The period can get shorter while a day is shown.
  const shown = Math.min(day ?? last, last);
  const read = `${days[shown].label} : ${money(values[shown])}`;
  const short = (value: number) => wide(`${value < 0 ? "−" : ""}${Number(minorToMajorString(Math.abs(value), currency)).toLocaleString("fr-FR")}`);
  // Four or five dates; whole weeks as soon as there is room for them.
  const every = days.length < 14 ? Math.ceil(days.length / 4) : Math.ceil(days.length / 35) * 7;

  return (
    <div className="mt-9 flex gap-2.5 text-[13px] text-[#6b6380] tabular-nums">
      <div aria-hidden className="relative h-40 lg:h-[184px]">
        {/* Holds the width of the widest number. */}
        <span className="invisible">{ticks.map(short).reduce((a, b) => (b.length > a.length ? b : a))}</span>
        {ticks.map((tick) => (
          <span key={tick} style={{ top: `${y(tick)}%` }} className="absolute right-0 -translate-y-1/2">
            {short(tick)}
          </span>
        ))}
      </div>
      <div className="relative min-w-0 flex-1 pb-7">
        <div
          className="relative h-40 rounded-lg outline-[#5b3fd0] has-focus-visible:outline-3 has-focus-visible:outline-offset-4 lg:h-[184px]"
          onMouseMove={(event) => {
            const box = event.currentTarget.getBoundingClientRect();
            setDay(Math.min(last, Math.max(0, Math.round(((event.clientX - box.left) / box.width) * last))));
          }}
          onMouseLeave={() => setDay(null)}
        >
          {ticks.map((tick) => (
            <span key={tick} aria-hidden style={{ top: `${y(tick)}%` }} className={cn("absolute inset-x-0 border-t", tick === 0 ? "border-[#8f86a6]" : "border-[#efeaf7]")} />
          ))}
          {last > 0 && (
            <svg aria-hidden viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 size-full overflow-visible">
              <path d={`M0 ${y(0)}${values.map((value, index) => `L${x(index)} ${y(value)}`).join("")}L100 ${y(0)}Z`} fill="#5b3fd0" fillOpacity="0.1" />
              <path d={values.map((value, index) => `${index ? "L" : "M"}${x(index)} ${y(value)}`).join("")} fill="none" stroke="#5b3fd0" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
            </svg>
          )}
          <span aria-hidden style={{ left: `${x(shown)}%`, top: `${y(values[shown])}%` }} className="absolute size-3 -translate-1/2 rounded-full border-2 border-white bg-[#5b3fd0]" />
          <span
            aria-hidden
            style={{ left: `${x(shown)}%`, top: `${y(values[shown])}%` }}
            className={cn(
              "pointer-events-none absolute -mt-2.5 -translate-y-full rounded-lg bg-[#14102b] px-2.5 py-1 text-[13px] leading-[18px] font-bold whitespace-nowrap text-white",
              x(shown) > 66 ? "-translate-x-full" : x(shown) > 33 && "-translate-x-1/2",
            )}
          >
            {read}
          </span>
          <input
            type="range"
            min={0}
            max={last}
            value={shown}
            onChange={(event) => setDay(Number(event.target.value))}
            aria-label="Le résultat, un jour à la fois"
            aria-valuetext={read}
            className="absolute inset-0 size-full cursor-crosshair opacity-0"
          />
        </div>
        {days.map(({ label }, index) =>
          (last - index) % every === 0 && (index === last || x(index) > 6) ? (
            <span
              key={label}
              aria-hidden
              style={{ left: `${x(index)}%` }}
              className={cn(
                "absolute bottom-0 leading-5 whitespace-nowrap",
                (last - index) % (every * 2) !== 0 && "max-sm:hidden",
                index === last && last > 0 ? "-translate-x-full" : "-translate-x-1/2",
              )}
            >
              {label}
            </span>
          ) : null,
        )}
      </div>
    </div>
  );
}
