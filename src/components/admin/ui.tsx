import type { ReactNode } from "react";
import Link from "next/link";

import { Face as ProfileFace, FOCUS_CARD, GAME_PICTURES } from "@/components/profile/profile-shared";
import { count, LILITA, points } from "@/components/wallet/wallet-shared";
import { gameName, getGameById } from "@/lib/games/registry";
import { cn } from "cn";
import { AdminIcon, type AdminIconName } from "./icons";

export { count, LILITA, points };

export const FOCUS = FOCUS_CARD;
export const BLOCK = "rounded-[18px] border-[1.5px] border-[#e6e0f2] bg-white";
export const LINES = "divide-y-[1.2px] divide-[#efeaf7]";
export const TITLE = cn(LILITA, "text-[21px] leading-7 lg:text-[23px]");
export const LINK = cn("rounded font-bold text-[#5b3fd0] hover:underline", FOCUS);

const BUTTON = cn(
  "inline-flex cursor-pointer items-center justify-center gap-2 rounded-[11px] font-bold whitespace-nowrap text-[#14102b] transition-colors disabled:cursor-not-allowed disabled:opacity-50 motion-reduce:transition-none",
  FOCUS,
);
/** The action expected: only one in a line or a block. */
export const BUTTON_YELLOW = cn(BUTTON, "bg-[#ffd54a] shadow-[0_3px_0_#b87c00] enabled:hover:bg-[#ffdf73]");
export const BUTTON_MAUVE = cn(BUTTON, "bg-[#ece7f7] hover:bg-[#e0d8f2]");
/** Refuse or ban, in a list… */
export const BUTTON_PINK = cn(BUTTON, "bg-[#fde8e5] text-[#a92318] hover:bg-[#fbd6d1]");
/** …and in a window. */
export const BUTTON_RED = cn(
  BUTTON,
  "rounded-[14px] bg-[#e23a2b] text-white shadow-[0_3px_0_#a92318] enabled:hover:bg-[#d13122]",
);
export const BUTTON_LILITA = cn(
  BUTTON,
  LILITA,
  "rounded-[14px] bg-linear-to-b from-[#ffd54a] to-[#f6b71c] text-[19px] font-normal shadow-[0_4px_0_#b87c00]",
);
/** Sizes: at the top of a page, and in a list. */
export const TALL = "h-11 px-4 text-[15px] lg:h-10";
export const SMALL = "h-[38px] px-4 text-[14.5px] lg:h-9";

export const FIELD =
  "w-full rounded-xl border-[1.5px] border-[#d5cde8] bg-white px-3.5 text-base font-semibold text-[#14102b] outline-none placeholder:font-medium placeholder:text-[#8f86a6] focus-visible:border-[#5b3fd0] focus-visible:ring-2 focus-visible:ring-[#5b3fd0]/35 aria-invalid:border-[#e23a2b] lg:text-[15.5px]";
export const LABEL = "block text-[14.5px] leading-5 font-bold lg:text-[15.5px]";
export const HINT = "text-sm leading-5 text-[#6b6380]";

const TONES = {
  green: "bg-[#e2f5ea] text-[#0a7540]",
  yellow: "bg-[#fff0bf] text-[#6e4a00]",
  red: "bg-[#fde8e5] text-[#a92318]",
  mauve: "bg-[#ece7f7] text-[#3b2798]",
  blue: "bg-[#e2effc] text-[#125bab]",
  grey: "bg-[#efecf5] text-[#6b6380]",
  dark: "bg-[#14102b] text-[#ffd54a]",
};
export type Tone = keyof typeof TONES;

export function Pill({ tone, children }: { tone: Tone; children: ReactNode }) {
  return (
    <span
      className={cn(
        "inline-flex h-[23px] w-fit shrink-0 items-center rounded-full px-[11px] text-[12.5px] font-bold whitespace-nowrap lg:h-[25px] lg:text-[13.5px]",
        TONES[tone],
      )}
    >
      {children}
    </span>
  );
}

/** Title of a page, what it is for, its actions, and the way back to the site. */
export function PageHeader({
  title,
  subtitle,
  phoneSubtitle = subtitle,
  children,
}: {
  title: string;
  subtitle: ReactNode;
  phoneSubtitle?: ReactNode;
  /** The buttons. */
  children?: ReactNode;
}) {
  return (
    <header className="mb-[13px] flex flex-wrap items-start gap-x-3.5 gap-y-3 lg:mb-[22px]">
      <div className="min-w-0 flex-1 basis-60 px-1 lg:px-0">
        <h1 className={cn(LILITA, "-mt-1 text-[29px] leading-9 break-words lg:mt-0 lg:text-[34px] lg:leading-10")}>
          {title}
        </h1>
        <p className="text-sm leading-5 text-[#6b6380] lg:mt-1 lg:text-[15.5px]">
          <span className="lg:hidden">{phoneSubtitle}</span>
          <span className="max-lg:hidden">{subtitle}</span>
        </p>
      </div>
      {children}
      <Link href="/" className={cn(BUTTON_MAUVE, TALL, "max-lg:hidden lg:mt-1")}>
        <AdminIcon name="site" />
        Voir le site
      </Link>
    </header>
  );
}

/** The round picture in front of an action to do, or a line of the journal. */
export function Dot({
  icon,
  color,
  className,
}: {
  icon: AdminIconName;
  color: string;
  className?: string;
}) {
  return (
    <span
      style={{ backgroundColor: color }}
      className={cn("grid size-10 shrink-0 place-items-center rounded-full text-white lg:size-11", className)}
    >
      <AdminIcon name={icon} className="size-[58%]" />
    </span>
  );
}

/** A number with its name above and a word below. */
export function Counter({
  label,
  value,
  children,
  className,
}: {
  label: string;
  value: ReactNode;
  children?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn(BLOCK, "min-w-0 px-3 py-[11px] lg:px-[19px] lg:pt-[15px] lg:pb-[13px]", className)}>
      <p className="text-[13.5px] leading-5 font-semibold text-[#6b6380] lg:text-[15px]">{label}</p>
      <p className={cn(LILITA, "mt-0.5 text-[25px] leading-8 break-words tabular-nums lg:text-[32px] lg:leading-9")}>{value}</p>
      {children && (
        <p className="text-[12.5px] leading-5 text-[#6b6380] lg:mt-0.5 lg:text-sm">{children}</p>
      )}
    </div>
  );
}

/** The face of a player, or the one of all the robots. */
export function Face({
  src,
  robot,
  className,
}: {
  src?: string | null;
  robot?: boolean;
  className?: string;
}) {
  const size = cn("size-[38px] shrink-0 rounded-full", className);
  if (robot) {
    return (
      <span className={cn(size, "grid place-items-center bg-[#dcd6ea] text-[#5d5475]")}>
        <AdminIcon name="robot" className="size-[66%]" />
      </span>
    );
  }
  return <ProfileFace src={src ?? null} className={size} />;
}

export function GameIcon({ game, className }: { game: string; className?: string }) {
  const size = cn("size-[38px] shrink-0 rounded-[8.5px] lg:size-10", className);
  return GAME_PICTURES[game] ? (
    // eslint-disable-next-line @next/next/no-img-element -- a small drawing
    <img src={GAME_PICTURES[game]} alt="" className={size} />
  ) : (
    <span className={cn(size, "grid place-items-center bg-[#5b3fd0] text-white")}>
      <AdminIcon name="games" className="size-[62%]" />
    </span>
  );
}

/** The French name of a game, from the registry; an unknown one keeps its id. */
export function gameLabel(id: string): string {
  const game = getGameById(id);
  return game ? gameName(game) : id;
}

export interface Column<Row> {
  title: string;
  cell: (row: Row) => ReactNode;
  /** For the title and the cells: `text-right`, `w-…`. */
  className?: string;
}

/**
 * A table when there is room, blocks when there is not: nothing useful is
 * hidden, nothing overflows.
 */
export function List<Row>({
  label,
  rows,
  rowKey,
  columns,
  block,
  narrow,
  compact,
  rowClass = "h-[62px]",
}: {
  label: string;
  rows: Row[];
  rowKey: (row: Row) => string;
  columns: Column<Row>[];
  /** The same row without a table… */
  block?: (row: Row) => ReactNode;
  /** …or all of them. */
  narrow?: ReactNode;
  /** Few columns: a table fits in half a page. */
  compact?: boolean;
  rowClass?: string;
}) {
  return (
    <div className="@container">
      <div className={cn(BLOCK, "px-[17px] pb-1 max-lg:hidden", compact ? "@max-xl:hidden" : "@max-4xl:hidden")}>
        <table className="w-full text-left text-[15.5px]" aria-label={label}>
          <thead>
            <tr className="h-[42px] text-[13.5px] text-[#6b6380]">
              {columns.map((column, index) => (
                <th
                  key={index}
                  scope="col"
                  className={cn("pr-4 font-semibold last:pr-0", column.className)}
                >
                  {column.title || <span className="sr-only">Actions</span>}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={rowKey(row)} className={cn("border-t-[1.2px] border-[#efeaf7]", rowClass)}>
                {columns.map((column, index) => (
                  <td key={index} className={cn("py-1.5 pr-4 last:pr-0", column.className)}>
                    {column.cell(row)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className={compact ? "lg:@xl:hidden" : "lg:@4xl:hidden"}>
        {narrow ?? (
          <ul aria-label={label} className={cn(BLOCK, LINES, "px-3.5")}>
            {rows.map((row) => (
              <li key={rowKey(row)}>{block?.(row)}</li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

/** A face, a name in bold and one line under it. */
export function Who({
  image,
  robot,
  name,
  children,
}: {
  image?: string | null;
  robot?: boolean;
  name: ReactNode;
  children?: ReactNode;
}) {
  return (
    <span className="flex min-w-0 items-center gap-2.5">
      <Face src={image} robot={robot} />
      <NameLines name={name}>{children}</NameLines>
    </span>
  );
}

export function NameLines({ name, children }: { name: ReactNode; children?: ReactNode }) {
  return (
    <span className="block min-w-0 flex-1 text-left">
      <span className="block text-base leading-5 font-bold break-words">{name}</span>
      {children && (
        <span className="block text-[13.5px] leading-[18px] font-medium break-words text-[#6b6380]">
          {children}
        </span>
      )}
    </span>
  );
}

/** Every line of the filters, in a file. */
export function ExportLink({ href }: { href: string }) {
  return (
    <a
      href={href}
      download
      aria-label="Exporter"
      className={cn(BUTTON_MAUVE, "h-11 min-w-[46px] text-[15px] lg:min-w-32")}
    >
      <AdminIcon name="download" />
      <span className="max-lg:hidden">Exporter</span>
    </a>
  );
}

/** « 1 à 7 sur 13 » and the two arrows. */
export function Pager({
  page,
  pageSize,
  total,
  note,
  href,
}: {
  page: number;
  pageSize: number;
  total: number;
  /** « , sans les robots » */
  note?: string;
  href: (page: number) => string;
}) {
  if (total === 0) return null;
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const from = (page - 1) * pageSize + 1;
  const arrow = (to: number, icon: "previous" | "next", label: string) =>
    to >= 1 && to <= pages ? (
      <Link
        href={href(to)}
        aria-label={label}
        className={cn(BUTTON_MAUVE, "size-11 lg:size-[38px]")}
      >
        <AdminIcon name={icon} />
      </Link>
    ) : (
      <span
        aria-hidden
        className="grid size-11 place-items-center rounded-[11px] bg-[#ece7f7] text-[#a99fd0] lg:size-[38px]"
      >
        <AdminIcon name={icon} />
      </span>
    );

  return (
    <nav aria-label="Pages" className="mt-3.5 flex items-center justify-between gap-3 px-1 lg:px-0">
      <p className="text-[14.5px] text-[#6b6380]">
        {`${count(from)} à ${count(Math.min(total, from + pageSize - 1))} sur ${count(total)}${note ?? ""}`}
      </p>
      {pages > 1 && (
        <span className="flex gap-2">
          {arrow(page - 1, "previous", "Page précédente")}
          {arrow(page + 1, "next", "Page suivante")}
        </span>
      )}
    </nav>
  );
}

/** Nothing to show, nothing found, or a server which does not answer. */
export function EmptyBlock({
  icon,
  color,
  title,
  children,
  action,
}: {
  icon: AdminIconName;
  color?: string;
  title: string;
  children: ReactNode;
  action?: ReactNode;
}) {
  return (
    <section className={cn(BLOCK, "flex flex-col items-center px-5 py-8 text-center lg:py-[34px]")}>
      <Dot icon={icon} color={color ?? "#8f86a6"} className="size-14 lg:size-14" />
      <h2 className={cn(LILITA, "mt-4 text-[22px] leading-7 text-balance lg:text-2xl")}>{title}</h2>
      <p className="mt-1.5 max-w-[42ch] text-[15px] leading-[22px] text-[#6b6380]">{children}</p>
      {action && <div className="mt-5">{action}</div>}
    </section>
  );
}

/** Nothing in the list: either nothing exists, or the search is too narrow. */
export function NoResult({
  filtered,
  clearHref,
  notFound = "Aucun résultat",
  advice = "Essaie un autre mot, ou enlève les filtres.",
  icon,
  title,
  children,
}: {
  filtered: boolean;
  /** The same page, without any filter. */
  clearHref: string;
  notFound?: string;
  advice?: string;
  icon: AdminIconName;
  title: string;
  children: ReactNode;
}) {
  return filtered ? (
    <EmptyBlock
      icon="search"
      color="#5b3fd0"
      title={notFound}
      action={
        <Link href={clearHref} className={cn(BUTTON_MAUVE, TALL)}>
          Effacer la recherche
        </Link>
      }
    >
      {advice}
    </EmptyBlock>
  ) : (
    <EmptyBlock icon={icon} title={title}>
      {children}
    </EmptyBlock>
  );
}

/** Filters side by side; on a phone they slide. */
export function Chips({
  label,
  chips,
}: {
  label: string;
  chips: { label: string; href: string; count?: number; open: boolean }[];
}) {
  return (
    <nav aria-label={label} className="-mx-3 overflow-x-auto px-3 py-1 [scrollbar-width:none] lg:mx-0 lg:px-0">
      <ul className="flex w-max gap-2">
        {chips.map((chip) => (
          <li key={chip.label}>
            <Link
              href={chip.href}
              aria-current={chip.open ? "true" : undefined}
              className={cn(
                "flex h-[39px] items-center gap-2.5 rounded-full border-[1.5px] px-3.5 text-[15px] font-bold whitespace-nowrap",
                chip.open ? "border-[#14102b] bg-[#14102b] text-white" : "border-[#d5cde8] bg-white hover:border-[#a99fd0]",
                FOCUS,
              )}
            >
              {chip.label}
              {chip.count !== undefined && (
                <span className={chip.open ? "text-[#ffd54a]" : "text-[#6b6380]"}>{count(chip.count)}</span>
              )}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/** « de Kevin », « d’Aline » */
export const ofName = (name: string) => (/^[aeiouàâéèêëîïôöûü]/i.test(name) ? `d’${name}` : `de ${name}`);

/** A question with its answers side by side. */
export function Choices<Value extends string>({
  label,
  hideLabel,
  value,
  options,
  onChange,
  className,
}: {
  label: string;
  hideLabel?: boolean;
  /** Undefined: nothing chosen yet. */
  value: Value | undefined;
  options: readonly { value: Value; label: ReactNode }[];
  onChange: (value: Value) => void;
  className?: string;
}) {
  return (
    <fieldset className={cn("min-w-0", className)}>
      <legend className={cn(LABEL, "mb-2", hideLabel && "sr-only")}>{label}</legend>
      <div className="grid auto-cols-fr grid-flow-col gap-2">
        {options.map((option) => (
          <label
            key={option.value}
            className="grid min-h-11 cursor-pointer place-items-center rounded-xl border-[1.5px] border-[#d5cde8] bg-white px-1.5 text-center text-[13.5px] leading-[18px] font-bold outline-[#5b3fd0] has-checked:border-[#b87c00] has-checked:bg-[#ffd54a] has-focus-visible:outline-3 has-focus-visible:outline-offset-2 lg:text-[15px]"
          >
            <input
              type="radio"
              name={label}
              value={option.value}
              checked={option.value === value}
              onChange={() => onChange(option.value)}
              className="sr-only"
            />
            {option.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
