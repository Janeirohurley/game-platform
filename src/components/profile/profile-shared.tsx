import type { ReactNode } from "react";

import { LILITA } from "@/components/wallet/wallet-shared";
import { DEFAULT_AVATAR } from "@/lib/profile/images";
import { cn } from "cn";

export const CARD =
  "rounded-[26px] bg-[#fffdf7] px-5 text-[#14102b] shadow-[0_10px_18px_#0b05248c]";
export const TITLE = cn(LILITA, "text-[25px] leading-[30px] lg:text-[30px] lg:leading-9");
/** Focus ring on a white card. */
export const FOCUS_CARD =
  "outline-[#5b3fd0] focus-visible:outline-3 focus-visible:outline-offset-2";
export const DANGER =
  "flex cursor-pointer items-center justify-center rounded-[15px] bg-[#e23a2b] font-bold text-white shadow-[0_4px_0_#a92318] transition-transform active:translate-y-0.5 disabled:cursor-not-allowed disabled:bg-[#e4deef] disabled:text-[#6b6380] disabled:shadow-[0_4px_0_#c9c0e0] motion-reduce:transition-none";
export const LINK_CARD = cn(
  "cursor-pointer rounded font-bold text-[#5b3fd0] hover:underline",
  FOCUS_CARD,
);

/** The drawing of each game played online. */
export const GAME_PICTURES: Record<string, string> = {
  chess: "/pieces/jeu-echecs.svg",
  checkers: "/pieces/jeu-dames.svg",
  tetris: "/pieces/jeu-tetris.svg",
  ludo: "/pieces/jeu-ludo.svg",
  rally: "/pieces/jeu-rally.svg",
  ikibuguzo: "/pieces/jeu-ikibuguzo.svg",
};

/** « 1 partie », « 6 parties ». */
export const plural = (count: number, word: string) =>
  `${count.toLocaleString("fr-FR")} ${word}${count > 1 ? "s" : ""}`;

export function Face({ src, className }: { src: string | null; className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- any address on the web
    <img
      src={src || DEFAULT_AVATAR}
      alt=""
      className={cn("rounded-full object-cover", className)}
    />
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="mt-3 text-[15px] leading-6 text-[#6b6380] lg:text-[17px]">{children}</p>;
}
