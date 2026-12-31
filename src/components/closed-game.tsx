import { headers } from "next/headers";

import ArcadeShell from "@/components/arcade-shell";
import { GameUnavailableNotice } from "@/components/game-unavailable-notice";
import { getSeat } from "@/lib/admin/realtime-rooms";
import { auth } from "@/lib/auth";
import { gameName, getGameById } from "@/lib/games/registry";
import { getClosedRules } from "@/lib/site-rules";

/**
 * The page of a game an administrator hid. Null while it is open, and for a
 * player who comes back to a table of this game: it goes to its end.
 */
export async function closedGamePage(id: string, { seated = false } = {}) {
  if (!(await getClosedRules()).includes(`game:${id}`)) return null;
  if (seated) {
    const session = await auth.api.getSession({ headers: await headers() });
    const seat = session && ((await getSeat(session.user.id)) as { gameId?: string } | null | undefined);
    if (seat?.gameId === id) return null;
  }
  return (
    <ArcadeShell>
      <div className="dark m-auto p-4">
        <GameUnavailableNotice closed gameTitle={gameName(getGameById(id)!)} backHref="/games" />
      </div>
    </ArcadeShell>
  );
}
