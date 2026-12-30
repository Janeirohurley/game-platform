import type { ReactNode } from "react";

import { count, LILITA } from "@/components/wallet/wallet-shared";
import type { PublicGamerProfileView } from "@/lib/profile/read-model";
import { XP_PER_LEVEL } from "@/lib/db/schema/profiles";
import { cn } from "cn";

function playTime(totalSeconds: number): string {
  if (totalSeconds < 60) return `${totalSeconds} s`;
  const minutes = Math.round(totalSeconds / 60);
  if (minutes < 60) return `${minutes} min`;
  return `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, "0")}`;
}

/** Level and XP, then rating, matches, wins and play time. */
export function ProfileStatsStrip({ data }: { data: PublicGamerProfileView }) {
  const xp = data.xp % XP_PER_LEVEL;

  return (
    <section
      aria-label="Tes chiffres"
      className="grid grid-cols-2 gap-2.5 lg:grid-cols-[408fr_repeat(4,194fr)] lg:gap-4"
    >
      <div className="col-span-2 min-h-[88px] rounded-[18px] bg-[#ffd54a] px-[18px] pt-3 pb-2 text-[#14102b] lg:col-span-1 lg:min-h-[120px] lg:rounded-[22px] lg:px-[26px] lg:pt-4">
        <div className="flex items-baseline justify-between">
          <h2 className={cn(LILITA, "text-[24px] leading-7 lg:text-[30px] lg:leading-9")}>
            Niveau {data.level}
          </h2>
          <p className="text-[13.5px] font-bold text-[#5b4300] lg:text-base">
            encore {data.xpToNextLevel} XP
          </p>
        </div>
        <div
          role="progressbar"
          aria-label="Vers le niveau suivant"
          aria-valuemin={0}
          aria-valuemax={XP_PER_LEVEL}
          aria-valuenow={xp}
          className="mt-1.5 h-3 overflow-hidden rounded-full bg-[#b87c00]/45 lg:mt-2.5 lg:h-4"
        >
          <div
            className="h-full rounded-full bg-[#14102b]"
            style={{ width: `${(xp / XP_PER_LEVEL) * 100}%` }}
          />
        </div>
        <p className="mt-1.5 text-[13px] leading-5 font-semibold text-[#5b4300] lg:mt-2 lg:text-[15px] lg:leading-6">
          {xp} XP sur {XP_PER_LEVEL}
        </p>
      </div>

      <Stat label="Cote" value={count(data.rating)} />
      <Stat label="Parties jouées" value={count(data.gamesPlayed)} />
      <Stat label="Victoires" value={`${data.winRate.toLocaleString("fr-FR")} %`}>
        <div aria-hidden="true" className="mt-0.5 h-1.5 rounded-full bg-white/16 lg:mt-1 lg:h-2">
          <div
            className="h-full rounded-full bg-[#4fd08a]"
            style={{ width: `${data.winRate}%` }}
          />
        </div>
      </Stat>
      <Stat label="Temps de jeu" value={playTime(data.totalPlaySeconds)} />
    </section>
  );
}

function Stat({
  label,
  value,
  children,
}: {
  label: string;
  value: string;
  children?: ReactNode;
}) {
  return (
    <div className="min-h-[78px] rounded-[18px] border-[1.5px] border-white/14 bg-white/9 px-[14.5px] pt-[9px] pb-2 lg:min-h-[120px] lg:rounded-[22px] lg:px-[22.5px] lg:pt-[17px]">
      <p className="text-[13.5px] leading-5 font-semibold text-[#d6cff0] lg:text-base lg:leading-6">
        {label}
      </p>
      <p
        className={cn(
          LILITA,
          "text-[26px] leading-[34px] whitespace-nowrap text-[#ffd54a] lg:text-[36px] lg:leading-[46px]",
        )}
      >
        {value}
      </p>
      {children}
    </div>
  );
}
