"use client";

import type { ReactNode } from "react";

import { ARCADE_FONTS } from "@/components/arcade-fonts";
import { Select, SelectContent, SelectItem, SelectTrigger } from "@/components/ui/select";
import { MONEY_CODES } from "@/lib/wallet/currencies";
import { cn } from "cn";

const moneyName = (code: string) => new Intl.DisplayNames("fr", { type: "currency" }).of(code);
/** The signs people write, not the official code: a franc of Burundi is « FBu ». */
const MONEY_SIGNS: Record<(typeof MONEY_CODES)[number], string> = {
  BIF: "FBu", RWF: "FRw", UGX: "USh", USD: "$", EUR: "€", GBP: "£", KES: "KSh", TZS: "TSh", NGN: "₦", ZAR: "R",
};

/** Round flags: circle-flags, MIT (public/flags/LICENSE). */
export function Flag({ code, className }: { code: string; className: string }) {
  // eslint-disable-next-line @next/next/no-img-element -- a small local SVG
  return <img src={`/flags/${code.toLowerCase()}.svg`} alt="" className={cn("shrink-0 rounded-full ring-1 ring-[#14102b]/10", className)} />;
}

/** The button is up to the page: `className` and `children`. */
export function CurrencySelect({
  value,
  onChange,
  className,
  children,
  "aria-describedby": describedBy,
}: {
  value: string;
  onChange: (code: string) => void;
  className: string;
  children: ReactNode;
  "aria-describedby"?: string;
}) {
  return (
    <Select value={value} onValueChange={(code) => code && onChange(code)}>
      <SelectTrigger aria-label={`Changer la monnaie, maintenant ${value}`} aria-describedby={describedBy} className={className}>
        {children}
      </SelectTrigger>
      <SelectContent
        align="end"
        sideOffset={8}
        alignItemWithTrigger={false}
        className={cn(
          ARCADE_FONTS,
          "max-h-[min(350px,var(--available-height))] w-[min(330px,calc(100vw-24px))] [scrollbar-width:none] rounded-[18px] bg-white p-1.5 text-[#14102b] shadow-[0_18px_44px_rgba(20,16,43,0.22)] ring-[1.5px] ring-[#e6e0f2] motion-reduce:animate-none",
        )}
      >
        {MONEY_CODES.map((code) => (
          <SelectItem
            key={code}
            value={code}
            className="min-h-13 cursor-pointer rounded-xl py-1.5 pr-10 pl-2 text-[15px] font-semibold focus:bg-[#f1edfb] focus:text-[#14102b] data-[selected]:bg-[#ffd54a]! focus:data-[selected]:ring-2 focus:data-[selected]:ring-[#b87c00] focus:data-[selected]:ring-inset not-data-[variant=destructive]:focus:**:text-[#14102b]"
          >
            <Flag code={code} className="size-8" />
            <span className="min-w-0 flex-1 self-center truncate first-letter:uppercase">
              {moneyName(code)} <span className="font-medium">({MONEY_SIGNS[code]})</span>
            </span>
            <span className="self-center text-[13.5px] font-bold">{code}</span>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
