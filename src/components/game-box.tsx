import Image from "next/image";
import type { CSSProperties } from "react";

import { boxColors } from "@/lib/games/library";
import { gameName, playersLabel, type GameEntry } from "@/lib/games/registry";
import { cn } from "cn";

const LILITA = "font-(family-name:--font-lilita)";

/** Width given by `--box` on a parent, every other size follows. */
export const BOX_SIZE = "h-[calc(var(--box)*1.22)] w-(--box) shrink-0";

/** Front and side of a game box, filling its parent. */
export function BoxFace({ game }: { game: GameEntry }) {
  const { box, ink } = boxColors(game);
  const name = gameName(game);

  return (
    <div
      style={{ "--color": box, color: ink } as CSSProperties}
      className="flex size-full"
    >
      <div
        aria-hidden
        className="w-[9%] bg-[color-mix(in_srgb,var(--color),#000_45%)] [clip-path:polygon(0_5%,100%_0,100%_100%,0_100%)]"
      />

      <div className="relative flex min-w-0 flex-1 flex-col items-center justify-between rounded-r-md bg-(--color) bg-[linear-gradient(135deg,#ffffff38,transparent_45%,#0000001f)] px-[5%] pb-[6%] pt-[7%] shadow-[4px_4px_10px_#14102b55]">
        <h3
          className={cn(
            LILITA,
            "line-clamp-2 max-w-full text-center leading-[1.05] wrap-anywhere",
            name.length > 11
              ? "text-[calc(var(--box)*0.118)]"
              : "text-[calc(var(--box)*0.155)]",
          )}
        >
          {name}
        </h3>

        <div className="relative my-[4%] min-h-0 w-full flex-1">
          {game.art ? (
            <Image
              src={game.art}
              alt=""
              fill
              sizes="180px"
              className="object-contain"
            />
          ) : (
            <span
              aria-hidden
              className={cn(
                LILITA,
                "grid h-full place-items-center text-[calc(var(--box)*0.36)] leading-none opacity-45",
              )}
            >
              {game.icon ?? name.slice(0, 2).toUpperCase()}
            </span>
          )}
        </div>

        <p className="w-full whitespace-nowrap rounded-full bg-[#14102b]/75 py-[2.5%] text-center text-[max(10.5px,calc(var(--box)*0.072))] font-medium leading-tight text-white">
          {game.status === "live" ? playersLabel(game) : "Bientôt"}
        </p>
      </div>
    </div>
  );
}
