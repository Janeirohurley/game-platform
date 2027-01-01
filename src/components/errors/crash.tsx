import { BUTTON, BUTTON_YELLOW, FOCUS } from "@/components/arcade-styles";
import { cn } from "cn";

import { Spill } from "./art";

/** The body of a page that could not be shown. */
export function Crash({ onRetry }: { onRetry: () => void }) {
  return (
    <div className="grid flex-1 grid-cols-1 content-evenly">
      <section
        role="alert"
        className="grid justify-items-center gap-4 px-5 pt-1 pb-1.5 text-center sm:grid-cols-[auto_auto] sm:items-center sm:justify-center sm:justify-items-start sm:gap-[clamp(40px,5vw,84px)] sm:px-10 sm:text-left"
      >
        <div className="w-[min(300px,78%)] sm:w-[clamp(260px,32vw,430px)]">
          <Spill />
        </div>
        <div className="sm:max-w-[540px]">
          <h1 className="font-(family-name:--font-lilita) text-[34px] leading-[1.06] text-balance sm:text-[clamp(38px,4.1vw,60px)]">
            Cette page n’a pas pu s’ouvrir
          </h1>
          <p className="mt-[9px] mb-[17px] max-w-[470px] text-[17px] leading-[25px] text-pretty text-[#ebe5ff] sm:mt-3 sm:mb-[22px] sm:text-[19px] sm:leading-7">
            Quelque chose a raté de notre côté. Réessaie, ou reviens à l’accueil.
          </p>
          <div className="grid justify-center gap-4 sm:flex sm:justify-start sm:gap-3.5">
            <button type="button" onClick={onRetry} className={cn(BUTTON, BUTTON_YELLOW, "min-h-[58px] cursor-pointer px-[30px] text-[21px]")}>
              Réessayer
            </button>
            {/* A whole new page, not a step inside the broken one. */}
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
            <a
              href="/"
              className={cn(FOCUS, "flex min-h-[50px] items-center justify-center rounded-[15px] bg-white/15 px-[18px] text-[16.5px] font-bold hover:bg-white/25 sm:min-h-[58px] sm:rounded-[18px]")}
            >
              Revenir à l’accueil
            </a>
          </div>
        </div>
      </section>
    </div>
  );
}
