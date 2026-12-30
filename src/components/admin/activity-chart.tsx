import { chartTicks, type DayCount } from "@/lib/admin/format";
import { plural } from "@/components/profile/profile-shared";
import { cn } from "cn";
import { count } from "./ui";

/** Matches per day; today is the yellow bar. */
export function ActivityChart({ days }: { days: DayCount[] }) {
  const ticks = chartTicks(Math.max(...days.map((day) => day.count)));
  const top = ticks.at(-1)!;
  const week = days.length === 7;
  // A date every week or every fortnight, counted from today.
  const step = days.length > 30 ? 15 : 7;

  return (
    <div className="mt-9 flex gap-2.5 text-[13px] text-[#6b6380] tabular-nums">
      <div aria-hidden className="relative h-40 min-w-4 lg:h-[184px]">
        {/* Holds the width of the widest number. */}
        <span className="invisible">{count(top)}</span>
        {ticks.map((tick) => (
          <span key={tick} style={{ bottom: `${(tick / top) * 100}%` }} className="absolute right-0 translate-y-1/2">
            {count(tick)}
          </span>
        ))}
      </div>
      <div className="relative min-w-0 flex-1 pb-7">
        <div aria-hidden className="absolute inset-x-0 top-0 h-40 lg:h-[184px]">
          {ticks.map((tick) => (
            <span key={tick} style={{ bottom: `${(tick / top) * 100}%` }} className="absolute inset-x-0 border-b-[1.2px] border-[#efeaf7]" />
          ))}
        </div>
        <ol className="relative flex h-40 lg:h-[184px]">
          {days.map((day, index) => {
            const today = index === days.length - 1;
            const named = week || (days.length - 1 - index) % step === 0;
            return (
              <li
                key={day.day}
                title={`${day.label} : ${plural(day.count, "partie")}`}
                className="relative flex min-w-0 flex-1 flex-col items-center justify-end"
              >
                <span className="sr-only">{`${day.label} : ${plural(day.count, "partie")}`}</span>
                {week && day.count > 0 && (
                  <span aria-hidden className="mb-1.5 text-sm leading-none font-bold text-[#14102b]">
                    {count(day.count)}
                  </span>
                )}
                <span
                  aria-hidden
                  style={{ height: `${(day.count / top) * 100}%` }}
                  className={cn(
                    "w-1/2 max-w-11",
                    week ? "rounded-md" : "w-[70%] rounded-[3px]",
                    today ? "bg-[#ffd54a]" : "bg-[#5b3fd0]",
                  )}
                />
                {named && (
                  <span
                    aria-hidden
                    className={cn("absolute top-full mt-2 leading-none whitespace-nowrap", !week && today && "right-0")}
                  >
                    {day.label}
                  </span>
                )}
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
}
