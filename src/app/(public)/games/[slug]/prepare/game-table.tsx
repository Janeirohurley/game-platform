import type { CSSProperties } from "react";
import { Plus } from "lucide-react";

import { FOCUS } from "@/components/arcade-styles";
import { BoxFace, BOX_SIZE } from "@/components/game-box";
import { boxColors } from "@/lib/games/library";
import type { GameEntry } from "@/lib/games/registry";
import type { SeatView } from "@/lib/games/setup";
import { cn } from "cn";

/** From this many seats, smaller pawns and labels. */
const CROWDED = 7;

function Pawn({ color }: { color: string }) {
  return (
    <svg
      aria-hidden
      viewBox="-37 -7 74 108"
      className="absolute bottom-[18%] left-1/2 w-[62%] -translate-x-1/2"
    >
      <ellipse cy="92" rx="36" ry="8" fill="#14102b" opacity=".45" />
      {/* The outline keeps dark pawns visible on the dark page. */}
      <g fill={color} stroke="#fff" strokeOpacity=".55" strokeWidth="5" paintOrder="stroke">
        <path d="M-13 30h26c2 24 8 38 20 50 2 8-10 14-33 14s-35-6-33-14c12-12 18-26 20-50z" />
        <circle cy="18" r="24" />
      </g>
      <path
        d="M2 30h11c2 24 8 38 20 50 2 8-9 13-29 14z"
        fill="#14102b"
        opacity=".28"
      />
      <circle cx="-8" cy="10" r="6" fill="#fff" opacity=".6" />
    </svg>
  );
}

function Seat({ seat, selected }: { seat: SeatView; selected: boolean }) {
  const free = seat.kind === "free";

  return (
    <>
      <span
        className={cn(
          "relative grid size-(--pawn) place-items-center rounded-full border-[3px] transition-colors motion-reduce:transition-none",
          free
            ? "border-dashed border-white/80 bg-[#14102b]/35"
            : selected
              ? "border-[#ffd54a] bg-[#ffd54a]/35"
              : "border-transparent bg-[#14102b]/25",
        )}
      >
        {free ? (
          <Plus aria-hidden strokeWidth={3} className="size-1/2" />
        ) : (
          <Pawn color={seat.color} />
        )}
      </span>
      <span
        className={cn(
          "relative -mt-1 flex max-w-(--label) flex-col items-center rounded-[10px] px-2 py-0.5 text-center text-[length:var(--text)] leading-tight shadow-[0_2px_6px_#14102b55]",
          free ? "bg-[#14102b] text-white" : "bg-white text-[#14102b]",
        )}
      >
        <span className="max-w-full truncate font-bold">{seat.name}</span>
        {seat.detail && (
          <span className="max-w-full truncate text-[0.88em] text-[#5d5679]">
            {seat.detail}
          </span>
        )}
      </span>
    </>
  );
}

/** The table seen from above, your seat always at the bottom. */
export function GameTable({
  game,
  seats,
  selected,
  onSelect,
}: {
  game: GameEntry;
  seats: SeatView[];
  /** Index of the seat being changed. */
  selected: number | null;
  /** Absent when the seats of this way cannot be changed. */
  onSelect?: (index: number) => void;
}) {
  const crowded = seats.length >= CROWDED;
  const felt = boxColors(game).box;

  return (
    <div className="@container mx-auto w-full max-w-[400px] md:max-w-[560px] lg:max-w-[760px]">
      <div
        style={{ "--felt": felt } as CSSProperties}
        className={cn(
          "relative aspect-[360/264] w-full lg:aspect-[760/640]",
          "[--box:16.5cqw] lg:[--box:20cqw]",
          crowded
            ? "[--label:17cqw] [--pawn:clamp(28px,8cqw,58px)] [--text:clamp(11px,2cqw,14px)]"
            : "[--label:23cqw] [--pawn:clamp(38px,10.5cqw,78px)] [--text:clamp(12px,2.2cqw,16px)]",
        )}
      >
        <div
          aria-hidden
          className="absolute inset-x-[10%] inset-y-[13%] rounded-[50%] border-[clamp(9px,2.6cqw,20px)] border-[#8a5230] bg-[radial-gradient(color-mix(in_srgb,var(--felt),white_22%),color-mix(in_srgb,var(--felt),black_12%))] shadow-[inset_0_0_30px_#14102b80,0_clamp(6px,1.8cqw,14px)_0_#4a2614,0_30px_50px_#14102b80]"
        >
          <div className="absolute inset-[5%] rounded-[50%] border-2 border-dotted border-white/45" />
        </div>

        <div
          aria-hidden
          className={cn(
            BOX_SIZE,
            "absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2",
            // Too small to be read on phones.
            "max-lg:[&_p]:hidden",
          )}
        >
          <BoxFace game={game} />
        </div>

        <ul aria-label="Autour de la table">
          {seats.map((seat, turn) => {
            const angle = (turn / seats.length) * 2 * Math.PI;
            const isSelected = seat.index === selected;
            const place = "flex flex-col items-center";

            return (
              <li
                key={seat.index}
                style={{
                  // Rounded: the server and the browser must agree.
                  left: `${(50 - 39 * Math.sin(angle)).toFixed(2)}%`,
                  top: `${(50 + 37 * Math.cos(angle)).toFixed(2)}%`,
                }}
                className="absolute -translate-x-1/2 -translate-y-1/2 transition-[left,top] duration-300 motion-reduce:transition-none"
              >
                {onSelect ? (
                  <button
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => onSelect(seat.index)}
                    className={cn(
                      place,
                      FOCUS,
                      "cursor-pointer rounded-2xl focus-visible:outline-offset-2",
                    )}
                  >
                    <Seat seat={seat} selected={isSelected} />
                  </button>
                ) : (
                  <div className={place}>
                    <Seat seat={seat} selected={false} />
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
