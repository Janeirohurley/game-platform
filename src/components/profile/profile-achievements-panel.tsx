import { LILITA } from "@/components/wallet/wallet-shared";
import type {
  PublicAchievementView,
  PublicGamerProfileView,
} from "@/lib/profile/read-model";
import { cn } from "cn";
import { CARD, Empty, TITLE } from "./profile-shared";

/** What the medals say. `of`: how many matches are asked, in one game or in all. */
const GOALS: Record<
  string,
  { mark: string; text: string; of?: number; gameId?: string }
> = {
  "first-win": { mark: "", text: "Gagne en ligne" },
  "ten-matches": { mark: "10", text: "10 parties en ligne", of: 10 },
  "fifty-matches": { mark: "50", text: "50 parties en ligne", of: 50 },
  "hundred-matches": { mark: "100", text: "100 parties en ligne", of: 100 },
  "streak-3": { mark: "×3", text: "3 victoires de suite" },
  "streak-10": { mark: "×10", text: "10 victoires de suite" },
  "ludo-25": { mark: "L", text: "25 parties", of: 25, gameId: "ludo" },
  "checkers-25": { mark: "D", text: "25 parties", of: 25, gameId: "checkers" },
};

/** Every medal, the ones still to win in grey with how far the player is. */
export function ProfileAchievementsPanel({
  data,
  className,
}: {
  data: PublicGamerProfileView;
  className?: string;
}) {
  const { achievements } = data;

  function progress({ code, unlockedAt, description }: PublicAchievementView) {
    const goal = GOALS[code];
    if (!goal) return description;
    if (unlockedAt || !goal.of) return goal.text;
    const played = goal.gameId
      ? (data.games.find(({ gameId }) => gameId === goal.gameId)?.gamesPlayed ?? 0)
      : data.gamesPlayed;
    // Medals are only given at the end of a match.
    return played >= goal.of ? "À la prochaine partie" : `${played} sur ${goal.of}`;
  }

  return (
    <section className={cn(CARD, "pt-[18px] pb-6 lg:px-5 lg:pt-[25px] lg:pb-[37px]", className)}>
      <div className="flex items-baseline justify-between lg:px-3">
        <h2 className={TITLE}>Succès</h2>
        <p className="text-sm font-bold text-[#6b6380] lg:text-[17px]">
          {achievements.filter(({ unlockedAt }) => unlockedAt).length} sur {achievements.length}
        </p>
      </div>

      {achievements.length === 0 ? (
        <Empty>Aucun succès pour le moment.</Empty>
      ) : (
        <ul className="mt-3 grid grid-cols-2 gap-y-[23px] text-center lg:mt-[7px] lg:grid-cols-4 lg:gap-y-[30px]">
          {achievements.map((achievement) => {
            const won = Boolean(achievement.unlockedAt);
            const mark = GOALS[achievement.code]?.mark ?? achievement.icon;
            return (
              <li key={achievement.code} title={achievement.description}>
                <span className="relative mx-auto block w-[58px] lg:w-[72px]">
                  {/* eslint-disable-next-line @next/next/no-img-element -- drawing */}
                  <img
                    src={`/pieces/medaille-${won ? (mark ? "gagnee" : "etoile") : "a-gagner"}.svg`}
                    alt=""
                    className="w-full"
                  />
                  <span
                    aria-hidden="true"
                    className={cn(
                      LILITA,
                      "absolute inset-x-0 top-0 grid h-[79%] place-items-center",
                      mark.length > 2
                        ? "text-[15.6px] lg:text-[19px]"
                        : "text-[19.5px] lg:text-[24px]",
                      won ? "text-[#6e4a00]" : "text-[#8f86a6]",
                    )}
                  >
                    {mark || (won ? "" : "★")}
                  </span>
                </span>
                <p
                  className={cn(
                    "mt-px text-sm leading-5 font-bold lg:text-base lg:leading-[22px]",
                    !won && "text-[#6b6380]",
                  )}
                >
                  {achievement.name}
                  <span className="sr-only">{won ? ", gagné" : ", à gagner"}</span>
                </p>
                <p className="text-[12.5px] leading-[18px] font-medium text-[#6b6380] lg:text-sm lg:leading-5">
                  {progress(achievement)}
                </p>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
