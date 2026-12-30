import type { ReactNode } from "react";
import Link from "next/link";

import { PieceIcon } from "@/components/piece-icon";
import { BUTTON_MAUVE, LILITA } from "@/components/wallet/wallet-shared";
import { DEFAULT_COVER } from "@/lib/profile/images";
import { capital } from "@/lib/profile/places";
import type { PublicGamerProfileView } from "@/lib/profile/read-model";
import { cn } from "cn";
import { CARD, Face, FOCUS_CARD } from "./profile-shared";

/** Cover, picture with the level, names, presentation, then « Modifier » or the presence. */
export function GamerProfileHeader({
  data,
  isOwner,
  children,
}: {
  data: PublicGamerProfileView;
  isOwner: boolean;
  /** Under the presentation: what a visitor can do. */
  children?: ReactNode;
}) {
  const { presence } = data;
  const facts = [
    ["pays", data.countryName],
    ["langue", capital(data.languageNames.join(", "))],
    ["date", `Joue depuis ${data.gamerSince.getUTCFullYear()}`],
  ] as const;

  return (
    <header className="relative">
      {/* eslint-disable-next-line @next/next/no-img-element -- any address on the web */}
      <img
        src={data.coverUrl || DEFAULT_COVER}
        alt=""
        className="h-28 w-full rounded-t-[24px] object-cover object-[72%_50%] lg:h-44 lg:rounded-t-[26px]"
      />

      <div
        className={cn(
          CARD,
          "relative -mt-8 rounded-[24px] px-[18px] pt-[65px] pb-5 lg:-mt-12 lg:min-h-[150px] lg:pt-6 lg:pr-8 lg:pb-5 lg:pl-[204px]",
        )}
      >
        <div className="absolute -top-[29px] left-[11px] lg:-top-[45px] lg:left-[21px]">
          <Face
            src={data.avatarUrl}
            className="size-[86px] border-5 border-[#fffdf7] bg-[#fffdf7] lg:size-[158px] lg:border-8"
          />
          <span
            className={cn(
              LILITA,
              "absolute top-[51px] left-[55px] grid size-[42px] place-items-center rounded-full border-3 border-[#fffdf7] bg-[#ffd54a] text-[18px] shadow-[0_2px_0_#b87c00] lg:top-[103px] lg:left-[111px] lg:size-[52px] lg:border-4 lg:text-[25px] lg:shadow-[0_3px_0_#b87c00]",
            )}
          >
            <span className="sr-only">Niveau </span>
            {data.level}
          </span>
        </div>

        {isOwner ? (
          <Link
            href="/profile?onglet=modifier"
            className={cn(
              BUTTON_MAUVE,
              FOCUS_CARD,
              "absolute top-4 right-4 h-[38px] w-[114px] rounded-[11px] text-[14.5px] after:absolute after:-inset-1 lg:top-6 lg:right-8 lg:h-12 lg:w-[150px] lg:gap-4 lg:rounded-[14px] lg:text-[17px]",
            )}
          >
            <PieceIcon name="modifier" className="size-5 max-lg:hidden" />
            Modifier
          </Link>
        ) : presence && presence.state !== "offline" ? (
          <p className="absolute top-[18px] right-4 flex h-[30px] items-center gap-2 rounded-full bg-[#e2f5ea] px-4 text-[13.5px] font-bold text-[#0a7540] lg:top-7 lg:right-8 lg:h-10 lg:px-[18px] lg:text-base">
            <span aria-hidden="true" className="size-2 rounded-full bg-[#12a35a] lg:size-3" />
            {presence.state === "in-match"
              ? `En partie, ${presence.game}`
              : "Regarde une partie"}
          </p>
        ) : null}

        <h1
          className={cn(
            LILITA,
            "text-[28px] leading-8 wrap-anywhere lg:max-w-[700px] lg:text-[44px] lg:leading-[50px]",
          )}
        >
          {data.displayName}
        </h1>
        <p className="mt-0.5 text-[15px] leading-5 font-semibold text-[#5b3fd0] lg:mt-0 lg:ml-0.5 lg:text-[18px] lg:leading-7">
          @{data.gamerTag}
        </p>

        <div className="mt-1.5 gap-x-5 lg:mt-1 lg:ml-0.5 lg:flex">
          {data.bio && (
            <p className="text-[14.5px] leading-5 font-medium whitespace-pre-wrap wrap-anywhere lg:w-[376px] lg:text-[17px] lg:leading-6">
              {data.bio}
            </p>
          )}
          <ul className="mt-2 flex flex-wrap content-start gap-x-4 gap-y-2 text-[13px] leading-5 font-semibold text-[#6b6380] lg:mt-0.5 lg:flex-1 lg:gap-x-7 lg:text-[15.5px]">
            {facts.map(
              ([icon, text]) =>
                text && (
                  <li key={icon} className="flex items-center gap-1.5">
                    <PieceIcon name={icon} className="size-[18px] lg:size-5" />
                    {text}
                  </li>
                ),
            )}
          </ul>
        </div>
        {children}
      </div>
    </header>
  );
}
