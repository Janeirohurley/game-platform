import type { GameState } from "../../types/game";
import { themeFor } from "../../data/boardTheme";
import { getTrack } from "../../utils/positionUtils";
import { progressForColor } from "../../utils/progress";

/** Who is ahead, computed like the indicator drawn on the board. */
export function Ranking({ gameState }: { gameState: GameState }) {
  const palette = themeFor(getTrack(gameState.playerCount).shape).players;
  const rows = gameState.players
    .map((player) => ({
      player,
      progress: progressForColor(gameState, player.color),
    }))
    .sort((a, b) => b.progress - a.progress);

  return (
    <ol className="grid gap-2.5 text-[15px]">
      {rows.map(({ player, progress }, index) => (
        <li key={player.id} className="flex items-center gap-2">
          <span className="w-4 shrink-0 text-[#6b6380]">{index + 1}</span>
          <span className="min-w-0 flex-1 truncate font-semibold">
            {player.name}
          </span>
          <span
            role="progressbar"
            aria-valuenow={progress}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label={`Progression de ${player.name}`}
            className="h-2.5 w-16 shrink-0 overflow-hidden rounded-full bg-[#e4deef]"
          >
            <span
              className="block h-full rounded-full"
              style={{
                width: `${progress}%`,
                backgroundColor: palette[player.color],
              }}
            />
          </span>
          <span className="w-11 shrink-0 text-right tabular-nums">
            {progress} %
          </span>
        </li>
      ))}
    </ol>
  );
}
