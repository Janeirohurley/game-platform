import type { Metadata } from "next";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import Link from "next/link";

import { ARCADE_FONTS } from "@/components/arcade-fonts";
import { FOCUS } from "@/components/arcade-styles";
import { AskAgain } from "@/components/ask-again";
import { readPause } from "@/lib/site-pause";

export const metadata: Metadata = {
  title: "Le site est en pause",
  robots: { index: false },
};

const DATE = new Intl.DateTimeFormat("fr-FR", { timeZone: "Africa/Bujumbura", weekday: "long", day: "numeric", month: "long" });
const TIME = new Intl.DateTimeFormat("fr-FR", { timeZone: "Africa/Bujumbura", hour: "2-digit", minute: "2-digit" });

/** A board at rest: two pawns beside the two bars of a pause. */
function Resting() {
  return (
    <svg viewBox="0 0 300 150" aria-hidden="true" className="w-[min(300px,78%)]">
      <ellipse cx="150" cy="138" rx="138" ry="9" fill="#14102b" opacity=".4" />
      {[
        { x: 42, light: "#f6b71c", dark: "#c98f08" },
        { x: 258, light: "#e23a2b", dark: "#a92318" },
      ].map(({ x, light, dark }) => (
        <g key={x} transform={`translate(${x} 42)`}>
          <path d="M-13 30h26c2 24 8 38 20 50 2 8-10 14-33 14s-35-6-33-14c12-12 18-26 20-50z" fill={light} />
          <path d="M2 30h11c2 24 8 38 20 50 2 8-9 13-29 14z" fill={dark} />
          <circle cy="18" r="24" fill={light} />
          <circle cx="-8" cy="10" r="6" fill="#fff" opacity=".6" />
        </g>
      ))}
      <rect x="96" y="22" width="108" height="116" rx="26" fill="#b87c00" />
      <rect x="96" y="14" width="108" height="116" rx="26" fill="#ffd54a" />
      <rect x="125" y="44" width="18" height="56" rx="7" fill="#14102b" />
      <rect x="157" y="44" width="18" height="56" rx="7" fill="#14102b" />
    </svg>
  );
}

/** Where the proxy sends everyone but the administrators while the site is paused. */
export default async function PausePage() {
  await connection();
  const until = await readPause();
  if (!until) redirect("/");
  return (
    <main
      lang="fr"
      className={`${ARCADE_FONTS} grid min-h-svh grid-rows-[1fr_auto] justify-items-center bg-[#33207a] bg-[radial-gradient(#1f125026_1px,transparent_1.5px),radial-gradient(circle_at_55%_45%,#4a30a8,#33207a_50%,#1f1250)] bg-size-[6px_6px,auto] px-5 text-center text-white`}
    >
      <AskAgain />
      <div className="grid max-w-[560px] content-center justify-items-center gap-4 py-8">
        <Resting />
        <h1 className="mt-2 font-(family-name:--font-lilita) text-[clamp(34px,5vw,52px)] leading-[1.06] text-balance">Le site est en pause</h1>
        <p className="text-[17px] leading-[25px] text-pretty text-[#ebe5ff] sm:text-[19px] sm:leading-7">
          On s’occupe de Game Arena pour un moment. Tu pourras revenir jouer :
        </p>
        <p className="rounded-[18px] bg-[#14102b]/55 px-6 py-3.5 font-(family-name:--font-lilita) text-[23px] leading-8 text-[#ffd54a] sm:text-[27px]">
          <time dateTime={until.toISOString()}>
            <span className="first-letter:uppercase inline-block">{DATE.format(until)}</span> à {TIME.format(until)}
          </time>
        </p>
        <p className="text-[15px] text-[#d9d0ff]">Heure du Burundi. Cette page s’ouvre toute seule dès le retour.</p>
      </div>
      <Link href="/sign-in?redirect=/admin" className={`flex min-h-11 items-center pb-2 text-[15px] text-[#d9d0ff] underline-offset-4 hover:text-white hover:underline ${FOCUS}`}>
        Administration
      </Link>
    </main>
  );
}
