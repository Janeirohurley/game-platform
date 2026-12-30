"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";

import { BUTTON, BUTTON_YELLOW } from "@/components/arcade-styles";
import { LILITA } from "@/components/wallet/wallet-shared";
import { visitPrivateProfile } from "@/lib/profile/actions";
import { cn } from "cn";

/**
 * What a visitor sees when the profile is private or does not exist. The
 * visit of a private profile is counted once, for its owner.
 */
export function PrivateProfileNotice({
  variant,
  gamerTag,
  targetUserId,
}: {
  variant: "private" | "not-found";
  gamerTag: string;
  /** Present only for the private variant. */
  targetUserId?: string;
}) {
  // Fire-once per mount (a ref, not state: no re-render needed).
  const loggedRef = useRef(false);

  useEffect(() => {
    if (variant !== "private" || !targetUserId || loggedRef.current) return;
    loggedRef.current = true;
    void visitPrivateProfile(targetUserId);
  }, [variant, targetUserId]);

  const isPrivate = variant === "private";

  return (
    <div className="flex flex-1 flex-col items-center px-4 pb-16 text-center">
      <div
        aria-hidden="true"
        className="relative mt-[114px] h-[188px] w-[300px] lg:mt-[45px] lg:h-[330px] lg:w-[600px]"
      >
        <div className="absolute inset-x-0 bottom-0 h-[84px] rounded-[50%] bg-[#0b0524]/32 lg:h-[152px]" />
        {/* eslint-disable-next-line @next/next/no-img-element -- drawing */}
        <img
          src={`/pieces/${isPrivate ? "profil-prive" : "pion-inconnu"}.svg`}
          alt=""
          className={cn(
            "absolute max-w-none",
            isPrivate
              ? "top-0 left-[60px] w-[200px] lg:left-[145px] lg:w-[343px]"
              : "top-[21px] left-[112px] w-[75px] lg:top-10 lg:left-[237px] lg:w-[126px]",
          )}
        />
        {!isPrivate && (
          <span
            className={cn(
              LILITA,
              "absolute inset-x-0 top-[38px] text-[32px] leading-9 text-[#ffd54a] lg:top-[68px] lg:text-[54px] lg:leading-[62px]",
            )}
          >
            ?
          </span>
        )}
      </div>

      <h1
        className={cn(
          LILITA,
          "mt-[27px] text-[32px] leading-10 text-balance wrap-anywhere lg:mt-[26px] lg:text-[52px] lg:leading-[64px]",
        )}
      >
        @{gamerTag} {isPrivate ? "joue en\u00a0privé" : "n’existe pas"}
      </h1>
      <p className="mt-2 min-h-12 text-base leading-6 font-medium text-[#d6cff0] lg:mt-1.5 lg:min-h-[60px] lg:text-[20px] lg:leading-[30px]">
        {isPrivate ? (
          <>
            Son profil est caché.
            <br />
            On ne voit que ses parties en ligne.
          </>
        ) : (
          "Aucun joueur ne porte ce pseudo."
        )}
      </p>
      <Link
        href="/games"
        className={cn(
          BUTTON,
          BUTTON_YELLOW,
          "mt-9 h-[58px] w-[300px] text-[25px] shadow-[0_5px_0_#b87c00] lg:mt-8 lg:h-16 lg:text-[28px]",
        )}
      >
        Voir les jeux
      </Link>
    </div>
  );
}
