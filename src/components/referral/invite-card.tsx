import Link from "next/link";

import { FOCUS } from "@/components/arcade-styles";
import { CARD } from "@/components/wallet/wallet-shared";
import { MATCHES_NEEDED } from "@/lib/referral/rules";
import type { Amount } from "@/lib/referral/view";
import { cn } from "cn";
import { reward } from "./referral-shared";

export interface InviteGift {
  inviterAmount: Amount;
  friendAmount: Amount;
}

/** « Invite un ami », under the prices of the Points page. */
export function InviteCard({ gift }: { gift: InviteGift }) {
  const { inviterAmount, friendAmount } = gift;
  const text = inviterAmount === 0 ? `${reward(friendAmount)} pour lui` : reward(inviterAmount);
  return (
    <Link
      href="/parrainage"
      className={cn(CARD, FOCUS, "mt-5 flex h-24 items-center gap-[11px] rounded-[26px] pr-[22px] pl-3.5 lg:mt-7 lg:h-[116px] lg:gap-[19px] lg:pr-8 lg:pl-4")}
    >
      <span aria-hidden="true" className="relative h-[66px] w-[64px] shrink-0 lg:h-[86px] lg:w-[83px]">
        {/* eslint-disable @next/next/no-img-element -- drawings */}
        <img src="/pieces/pion-rouge.svg" alt="" className="absolute top-0 left-0 h-full" />
        <img src="/pieces/pion-bleu.svg" alt="" className="absolute right-0 -bottom-[4%] h-4/5" />
        {/* eslint-enable @next/next/no-img-element */}
      </span>
      <span className="min-w-0 flex-1">
        <strong className="block text-[16.5px] leading-[22px] lg:text-[20px] lg:leading-7">Invite un ami</strong>
        <span className="block text-[14px] leading-[22px] font-medium text-[#6b6380] lg:text-[16.5px] lg:leading-7">
          {text} <span className="lg:hidden">quand il a joué</span>
          <span className="max-lg:hidden">quand il a fini {MATCHES_NEEDED} parties</span>
        </span>
      </span>
      <svg viewBox="-12 -12 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="size-6 shrink-0 lg:size-[29px]">
        <path d="M-3 -6L3 0L-3 6" />
      </svg>
    </Link>
  );
}
