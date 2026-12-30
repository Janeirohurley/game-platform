"use client";

import { useMemo } from "react";

import { partiesOf } from "@/lib/parties/parties";
import { useLiveRooms } from "@/lib/realtime/live-rooms";
import { cn } from "cn";

/** Every match of the site: the same number wherever it is written. */
export function useParties() {
  const { rooms, answered, offset } = useLiveRooms();
  const parties = useMemo(() => partiesOf(rooms), [rooms]);
  return { parties, answered, offset };
}

/** The green number beside « Parties »; nothing at zero. */
export function LiveCount({ className }: { className?: string }) {
  const count = useParties().parties.length;
  if (count === 0) return null;
  return (
    <b
      className={cn(
        "h-[22px] min-w-[22px] rounded-full bg-[#0f8a4b] px-[7px] text-center text-[13px] leading-[22px] font-bold text-white",
        className,
      )}
    >
      {count}
      <span className="sr-only"> en direct</span>
    </b>
  );
}
