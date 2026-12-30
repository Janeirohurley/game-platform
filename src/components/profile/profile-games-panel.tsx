import { count, LILITA, LINES } from "@/components/wallet/wallet-shared";
import type { PublicGamerProfileView } from "@/lib/profile/read-model";
import { cn } from "cn";
import { CARD, Empty, GAME_PICTURES, plural, TITLE } from "./profile-shared";

/** One line per game already played online. */
export function ProfileGamesPanel({
  data,
  className,
}: {
  data: PublicGamerProfileView;
  className?: string;
}) {
  return (
    <section className={cn(CARD, "pt-[18px] pb-3 lg:px-7 lg:pt-[23px] lg:pb-[17px]", className)}>
      <div className="flex items-baseline justify-between">
        <h2 className={TITLE}>{data.isOwner ? "Mes jeux" : "Ses jeux"}</h2>
        {data.games.length > 0 && (
          <p className="text-sm font-semibold text-[#6b6380] lg:text-base">Cote</p>
        )}
      </div>

      {data.games.length === 0 ? (
        <Empty>
          Aucune partie en ligne pour le moment. Les jeux arrivent ici dès la première
          partie finie.
        </Empty>
      ) : (
        <ul className={cn(LINES, "mt-2.5 lg:mt-[13px]")}>
          {data.games.map((game) => (
            <li
              key={game.gameId}
              className="flex min-h-[62px] items-center gap-3 py-1.5 lg:min-h-[68px] lg:gap-3.5"
            >
              {GAME_PICTURES[game.gameId] && (
                // eslint-disable-next-line @next/next/no-img-element -- drawing
                <img src={GAME_PICTURES[game.gameId]} alt="" className="size-[46px] lg:size-[50px]" />
              )}
              <div className="min-w-0 flex-1">
                <h3 className="text-base leading-5 font-bold lg:text-[18px] lg:leading-[22px]">
                  {game.title}
                </h3>
                <p className="text-[13px] leading-[18px] font-medium text-[#6b6380] lg:text-[14.5px] lg:leading-[22px]">
                  {plural(game.gamesPlayed, "partie")},{" "}
                  {/* The drawings: his own share of wins, the best streak of the others. */}
                  {data.isOwner || game.bestStreak < 2
                    ? `${game.winRate.toLocaleString("fr-FR")} % de victoires`
                    : `meilleure série ${game.bestStreak}`}
                </p>
              </div>
              <p className={cn(LILITA, "text-[21px] text-[#5b3fd0] lg:text-[25px]")}>
                {count(game.rating)}
              </p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
