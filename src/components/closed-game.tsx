import { headers } from "next/headers";
import Link from "next/link";

import ArcadeShell from "@/components/arcade-shell";
import { BUTTON, BUTTON_YELLOW } from "@/components/arcade-styles";
import { BoxFace, BOX_SIZE } from "@/components/game-box";
import { getSeat } from "@/lib/admin/realtime-rooms";
import { auth } from "@/lib/auth";
import { getGameById } from "@/lib/games/registry";
import { getClosedRules } from "@/lib/site-rules";
import { cn } from "cn";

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
      <div className="grid flex-1 grid-cols-1 content-evenly">
        <section
          aria-label="Jeu fermé"
          className="grid justify-items-center gap-4 px-5 pt-1 pb-1.5 text-center [--box:128px] sm:grid-cols-[auto_auto] sm:items-center sm:justify-center sm:justify-items-start sm:gap-[clamp(40px,5vw,84px)] sm:px-10 sm:text-left sm:[--box:clamp(150px,29svh,240px)]"
        >
          <div className={BOX_SIZE}>
            <BoxFace game={getGameById(id)!} />
          </div>
          <div className="grid justify-items-center sm:max-w-[540px] sm:justify-items-start">
            <h1 className="font-(family-name:--font-lilita) text-[34px] leading-[1.06] text-balance max-[359px]:text-[30px] sm:text-[clamp(38px,4.1vw,60px)]">
              Ce jeu est fermé
            </h1>
            <p className="mt-[9px] mb-[17px] max-w-[470px] text-[17px] leading-[25px] text-pretty text-[#ebe5ff] sm:mt-3 sm:mb-[22px] sm:text-[19px] sm:leading-7">
              Il n’est pas disponible pour le moment. Choisis-en un autre.
            </p>
            <Link href="/games" className={cn(BUTTON, BUTTON_YELLOW, "mb-1.5 min-h-[58px] px-[30px] text-[21px]")}>
              Retour au catalogue
            </Link>
          </div>
        </section>
      </div>
    </ArcadeShell>
  );
}
