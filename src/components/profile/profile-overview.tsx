import type { ReactNode } from "react";

import type { PublicGamerProfileView } from "@/lib/profile/read-model";
import { ProfileAchievementsPanel } from "./profile-achievements-panel";
import { ProfileActivityPanel } from "./profile-activity-panel";
import { ProfileGamesPanel } from "./profile-games-panel";
import { ProfileStatsStrip } from "./profile-stats-strip";

/** The figures and cards of a profile, `account` being for its owner only. */
export function ProfileOverview({
  data,
  account,
}: {
  data: PublicGamerProfileView;
  account?: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3.5 lg:gap-[18px]">
      <ProfileStatsStrip data={data} />
      <div className="flex flex-col gap-3.5 lg:grid lg:grid-cols-[760fr_470fr] lg:items-start lg:gap-[18px]">
        <div className="contents lg:flex lg:flex-col lg:gap-[18px]">
          <ProfileAchievementsPanel data={data} />
          <ProfileActivityPanel data={data} className="max-lg:order-2" />
        </div>
        <div className="contents lg:flex lg:flex-col lg:gap-[18px]">
          <ProfileGamesPanel data={data} className="max-lg:order-1" />
          {account}
        </div>
      </div>
    </div>
  );
}
