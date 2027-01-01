import { X } from "lucide-react";

import { titleAndRest } from "@/lib/realtime/failure";
import { cn } from "cn";

/** Why there was no seat, above the list: the reason, and watching when it is allowed. */
export function RefusalBanner({ text, onWatch, onClose }: { text: string; onWatch?: () => void; onClose: () => void }) {
  const [title, rest] = titleAndRest(text);
  return (
    <section
      role="alert"
      className={cn(
        "mb-4 grid grid-cols-[58px_1fr_40px] items-center gap-x-3 gap-y-2.5 rounded-[20px] bg-[#fffdf7] py-3 pr-2 pb-3.5 pl-3.5 text-[#14102b] shadow-[0_0_0_3px_#ffd54a,0_10px_22px_#0b05248c]",
        "sm:grid-cols-[66px_1fr_auto_40px] sm:gap-4 sm:py-3 sm:pr-3 sm:pl-[18px]",
      )}
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- a small drawing */}
      <img src="/pieces/table-pleine.svg" alt="" className="w-[58px] sm:w-[66px]" />
      <p className="min-w-0 text-[15px] leading-5 text-[#4c4561]">
        <b className="block font-(family-name:--font-lilita) text-xl leading-[25px] font-normal text-[#14102b]">{title}</b>
        {rest}
      </p>
      {onWatch && (
        <button
          type="button"
          onClick={onWatch}
          className="col-span-full mr-1.5 min-h-[46px] cursor-pointer rounded-[15px] bg-[#ece7f7] px-[18px] text-[16.5px] font-bold shadow-[0_4px_0_#c9c0e0] outline-[#5b3fd0] hover:bg-[#e3dcf4] focus-visible:outline-3 focus-visible:outline-offset-2 sm:col-auto sm:mr-0 sm:min-w-[120px] sm:shadow-none"
        >
          Regarder
        </button>
      )}
      <button
        type="button"
        onClick={onClose}
        aria-label="Fermer"
        className="col-start-3 row-start-1 grid h-11 w-10 cursor-pointer place-items-center self-start rounded-lg text-[#6b6380] outline-[#5b3fd0] focus-visible:outline-3 sm:col-start-4 sm:self-center"
      >
        <X aria-hidden strokeWidth={2.2} className="size-5" />
      </button>
    </section>
  );
}
