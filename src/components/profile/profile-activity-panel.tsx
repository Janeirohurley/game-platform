import { LINES } from "@/components/wallet/wallet-shared";
import type { PublicActivityView, PublicGamerProfileView } from "@/lib/profile/read-model";
import { cn } from "cn";
import { CARD, Empty, plural, TITLE } from "./profile-shared";

const OUTCOMES = {
  win: { label: "Gagné", color: "bg-[#12a35a]" },
  loss: { label: "Perdu", color: "bg-[#e23a2b]" },
  draw: { label: "Nul", color: "bg-[#8f86a6]" },
};

/** « 26 min », « 1 h », « 3 jours », else « hier », « 4 nov. » which stand alone. */
export function ago(date: Date, now: Date): { text: string; since: boolean } {
  const minutes = Math.max(0, Math.round((now.getTime() - date.getTime()) / 60_000));
  if (minutes < 1) return { text: "à l’instant", since: false };
  if (minutes < 60) return { text: `${minutes} min`, since: true };
  const hours = Math.round(minutes / 60);
  if (hours < 24) return { text: `${hours} h`, since: true };
  const days = Math.round(hours / 24);
  if (days < 2) return { text: "hier", since: false };
  if (days < 30) return { text: `${days} jours`, since: true };
  // A fixed zone: the server and the browser must write the same day.
  const text = new Intl.DateTimeFormat("fr-FR", {
    day: "numeric",
    month: "short",
    year: date.getUTCFullYear() === now.getUTCFullYear() ? undefined : "numeric",
    timeZone: "UTC",
  }).format(date);
  return { text, since: false };
}

function duration(seconds: number): string {
  const minutes = Math.round(seconds / 60);
  if (seconds < 60) return `${seconds} s`;
  if (minutes < 60) return `${minutes} min`;
  return `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, "0")}`;
}

function against({ opponentTags: [first, ...others] }: PublicActivityView): string {
  if (!first) return "";
  return ` contre @${first}${others.length ? ` et ${plural(others.length, "autre")}` : ""}`;
}

/** The last online matches, as the game server recorded them. */
export function ProfileActivityPanel({
  data,
  className,
}: {
  data: PublicGamerProfileView;
  className?: string;
}) {
  return (
    <section className={cn(CARD, "pt-[18px] pb-3 lg:px-8 lg:pt-[25px] lg:pb-3.5", className)}>
      <h2 className={TITLE}>Dernières parties</h2>

      {data.activity.length === 0 ? (
        <Empty>Aucune partie récente. Elles arrivent ici dès la première partie finie.</Empty>
      ) : (
        <ul className={cn(LINES, "mt-2 lg:mt-[9px]")}>
          {data.activity.map((match) => {
            const { label, color } = OUTCOMES[match.outcome];
            const { text, since } = ago(match.playedAt, data.readAt);
            const change = match.ratingDelta;
            return (
              <li
                key={match.id}
                className="flex min-h-[70px] items-center gap-3 py-2 lg:min-h-[72px] lg:gap-[18px]"
              >
                <span
                  className={cn(
                    "grid h-7 w-14 shrink-0 place-items-center rounded-full text-[13px] font-bold text-white lg:h-8 lg:w-[66px] lg:text-[14.5px]",
                    color,
                  )}
                >
                  {label}
                </span>
                <div className="flex min-w-0 flex-1 flex-wrap items-end justify-between gap-x-3 lg:flex-nowrap lg:items-center">
                  <div className="min-w-0 flex-1">
                    <p className="text-[15px] leading-5 font-bold wrap-anywhere lg:text-[18px] lg:leading-6">
                      {match.title}
                      {against(match)}
                    </p>
                    <p className="text-[13px] leading-[18px] font-medium text-[#6b6380] lg:text-[15px] lg:leading-[22px]">
                      {plural(match.playerCount, "joueur")}
                      {match.durationSeconds > 0 && `, ${duration(match.durationSeconds)}`}
                      {change !== 0 && `, cote ${change > 0 ? "+" : "−"}${Math.abs(change)}`}
                    </p>
                  </div>
                  <time
                    dateTime={match.playedAt.toISOString()}
                    className="shrink-0 text-[12.5px] leading-[18px] font-semibold text-[#6b6380] lg:text-[15px] lg:font-medium"
                  >
                    {since && <span className="max-lg:sr-only">il y a </span>}
                    {text}
                  </time>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
