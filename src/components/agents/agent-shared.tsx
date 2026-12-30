import type { ComponentProps, ReactNode } from "react";

import { BUTTON, BUTTON_YELLOW, FOCUS } from "@/components/arcade-styles";
import { Face } from "@/components/profile/profile-shared";
import { BUTTON_MAUVE, FIELD, LILITA, wide } from "@/components/wallet/wallet-shared";
import { formatMoney, parseMajorToMinor } from "@/lib/wallet/money";
import { cn } from "cn";

export const GREY = "text-[#6b6380]";
export const LABEL = "block text-[15px] leading-5 font-bold lg:text-[17px]";
const INPUT = cn(FIELD, "h-[53px] text-base font-bold placeholder:font-medium lg:h-[58px] lg:text-[19px]");

export const money = (minor: number, currency: string) => wide(formatMoney(minor, currency));

/** Null: this is not an amount. */
export function readMoneyText(text: string, currency: string): number | null {
  try {
    return parseMajorToMinor(text, currency);
  } catch {
    return null;
  }
}

/** Null: not a whole number above zero. */
export function readPoints(text: string): number | null {
  const digits = text.replace(/\s/g, "");
  return /^\d{1,12}$/.test(digits) && Number(digits) > 0 ? Number(digits) : null;
}

export function TextField({ id, label, unit, className, ...input }: { id: string; label: string; unit?: string } & ComponentProps<"input">) {
  return (
    <div className="mt-4 lg:mt-5">
      <label htmlFor={id} className={LABEL}>
        {label}
      </label>
      <div className="relative mt-1.5">
        <input id={id} autoComplete="off" {...input} className={cn(INPUT, unit && "pr-20", className)} />
        {unit && <span className={cn(GREY, "pointer-events-none absolute inset-y-0 right-4 flex items-center")}>{unit}</span>}
      </div>
    </div>
  );
}

const TONES = { yellow: "bg-[#fff0bf]", mauve: "bg-[#f1edfb]", green: "bg-[#e2f5ea]" };

/** A word on the left, the number that matters on the right. */
export function Line({ label, tone, children }: { label: string; tone: keyof typeof TONES; children: ReactNode }) {
  return (
    <p className={cn("mt-2.5 flex min-h-[50px] flex-wrap items-center justify-between gap-x-4 rounded-[14px] px-4 py-2 text-[15px] lg:min-h-[58px] lg:px-5 lg:text-[17px]", TONES[tone])}>
      <span>{label}</span>
      <strong className={cn(LILITA, "text-[21px] leading-7 font-normal lg:text-[25px]")}>{children}</strong>
    </p>
  );
}

/** What must be read before pressing. */
export function Warning({ red, children }: { red?: boolean; children: ReactNode }) {
  return (
    <p className={cn("mt-3 rounded-[14px] px-4 py-3 text-[15px] leading-5 font-semibold lg:text-[16px] lg:leading-6", red ? "bg-[#fde8e5] text-[#a51d12]" : "bg-[#fff0bf] text-[#6b4700]")}>
      {children}
    </p>
  );
}

export function Problem({ children }: { children: string | null }) {
  return (
    <div role="alert">{children && <Warning red>{children}</Warning>}</div>
  );
}

/** The number to read aloud, or the name to say. */
export function Dark({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <p className={cn(LILITA, "mt-3 rounded-[18px] bg-[#14102b] px-3 py-5 text-center text-[30px] leading-9 break-words text-[#ffd54a] lg:text-[38px] lg:leading-[46px]", className)}>
      {children}
    </p>
  );
}

export function Person({ name, image, children }: { name: string; image: string | null; children: ReactNode }) {
  return (
    <div className="mt-2.5 flex items-center gap-3.5 rounded-[14px] bg-[#e2f5ea] px-4 py-2.5">
      <Face src={image} className="size-12 rounded-full" />
      <p className="min-w-0">
        <strong className="block text-[17px] leading-6 break-words lg:text-[19px]">{name}</strong>
        <span className="block text-[14px] leading-5 break-words lg:text-[15px]">{children}</span>
      </p>
    </div>
  );
}

export const YELLOW = cn(
  BUTTON,
  BUTTON_YELLOW,
  "mt-5 min-h-[54px] w-full cursor-pointer px-4 py-2 text-center text-[22px] leading-7 whitespace-normal shadow-[0_5px_0_#b87c00] focus-visible:outline-[#5b3fd0] disabled:cursor-not-allowed disabled:bg-[#e4deef] disabled:bg-none disabled:text-[#9b90b8] disabled:shadow-none lg:text-[24px]",
);
export const MAUVE = cn(BUTTON_MAUVE, FOCUS, "mt-4 h-[50px] w-full text-[16px] focus-visible:outline-[#5b3fd0] disabled:opacity-60");
