import { PieceIcon } from "@/components/piece-icon";
import { LILITA } from "@/components/wallet/wallet-shared";
import { MATCHES_NEEDED } from "@/lib/referral/rules";
import { cn } from "cn";

const PAWNS = ["rouge", "bleu", "jaune", "vert"] as const;
export type PawnColor = (typeof PAWNS)[number];
export const pawnOf = (index: number) => PAWNS[index % PAWNS.length];

const STAR =
  "M0 -45L12.7 -14.5L45.7 -11.8L20.5 9.7L28.2 41.8L0 24.6L-28.2 41.8L-20.5 9.7L-45.7 -11.8L-12.7 -14.5Z";

/** Account confirmed, matches 1 to 3, star. The pawn stands on the last one reached. */
export function ReferralPath({
  confirmed,
  done,
  won,
  pawn,
  className,
}: {
  confirmed: boolean;
  done: number;
  won: boolean;
  pawn: PawnColor;
  className?: string;
}) {
  const reached = [
    confirmed,
    ...Array.from({ length: MATCHES_NEEDED }, (_, i) => done > i),
    won,
  ];
  const last = won ? -1 : reached.lastIndexOf(true);

  return (
    <div
      role="img"
      aria-label={
        won
          ? "Chemin fini"
          : `${confirmed ? "Compte confirmé" : "Compte pas encore confirmé"}, ${done} sur ${MATCHES_NEEDED}`
      }
      className={cn("relative flex justify-between pb-1", className)}
    >
      {/* The dots between the places. */}
      <svg
        aria-hidden="true"
        className="absolute inset-x-4 top-[14px] h-[5px] w-[calc(100%-2rem)] overflow-visible lg:top-[19px] lg:h-[7px]"
      >
        <line
          x1="0"
          x2="100%"
          y1="50%"
          y2="50%"
          stroke="#d5cde8"
          strokeLinecap="round"
          className="[stroke-dasharray:2_9] [stroke-width:5] lg:[stroke-dasharray:2_12] lg:[stroke-width:7]"
        />
      </svg>
      {reached.map((on, index) => {
        const star = index === reached.length - 1;
        return (
          <span
            key={index}
            className={cn(
              LILITA,
              "relative grid size-[34px] place-items-center rounded-[9px] text-[17.7px] leading-none lg:size-[46px] lg:rounded-[12px] lg:text-[24px]",
              !on && "bg-[#ece7f7] text-[#a59db9] shadow-[0_3px_0_#c9c0e0] lg:shadow-[0_4px_0_#c9c0e0]",
              on && star && "bg-[#ffd54a] text-[#b87c00] shadow-[0_3px_0_#b87c00] lg:shadow-[0_4px_0_#b87c00]",
              on && !star && "bg-[#12a35a] text-white shadow-[0_3px_0_#0a7540] lg:shadow-[0_4px_0_#0a7540]",
            )}
          >
            {index === last ? (
              // eslint-disable-next-line @next/next/no-img-element -- drawing
              <img src={`/pieces/pion-${pawn}.svg`} alt="" className="h-[31px] max-w-none lg:h-[42px]" />
            ) : star ? (
              <svg viewBox="-50 -50 100 100" aria-hidden="true" className={cn("w-[58%]", !on && "text-[#c9c0e0]")}>
                <path d={STAR} fill="currentColor" />
              </svg>
            ) : index === 0 ? (
              <PieceIcon name="valide" className="size-[22px] lg:size-[30px]" />
            ) : (
              index
            )}
          </span>
        );
      })}
    </div>
  );
}
