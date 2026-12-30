import { cn } from "cn";

export const FOCUS =
  "focus-visible:outline-3 focus-visible:outline-offset-4 focus-visible:outline-white";

export const BUTTON = cn(
  "flex items-center justify-center whitespace-nowrap rounded-[18px] text-[#14102b] transition-transform active:translate-y-1 motion-reduce:transition-none",
  "font-(family-name:--font-lilita)",
  FOCUS,
);

export const BUTTON_YELLOW =
  "bg-linear-to-b from-[#ffd54a] to-[#f6b71c] shadow-[0_6px_0_#b87c00]";
