import type { ReactNode } from "react";
import Link from "next/link";

import ArcadeShell from "@/components/arcade-shell";
import { FOCUS } from "@/components/arcade-styles";
import { CARD, LILITA } from "@/components/wallet/wallet-shared";
import { cn } from "cn";

/** The pages of an agent, one column. `visitor`: not an agent yet. */
export function AgentFrame({ title, text, back, visitor, children }: { title: string; text?: string; back?: boolean; visitor?: boolean; children: ReactNode }) {
  return (
    <ArcadeShell agent={!visitor}>
      <div className="mx-auto w-full max-w-[624px] flex-1 px-3 pb-12 lg:pt-3 lg:pb-16">
        {back && (
          <Link href="/agent" className={cn("ml-[5px] inline-flex min-h-11 items-center rounded-lg text-[16px] font-semibold text-[#d9d0ff] hover:text-white", FOCUS)}>
            ← Espace agent
          </Link>
        )}
        <h1 className={cn(LILITA, "px-[5px] text-[34px] leading-[43px] lg:text-[48px] lg:leading-[62px]")}>{title}</h1>
        {text && <p className="px-[5px] text-[16px] leading-6 text-[#cfc4f3] lg:text-[18px]">{text}</p>}
        <div className="mt-3 grid gap-4 lg:mt-5 lg:gap-5">{children}</div>
      </div>
    </ArcadeShell>
  );
}

export function AgentCard({ children, className }: { children: ReactNode; className?: string }) {
  return <section className={cn(CARD, "min-w-0 pt-[18px] pb-6 lg:pt-7 lg:pb-8", className)}>{children}</section>;
}
