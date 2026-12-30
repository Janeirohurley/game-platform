import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";

import ArcadeShell from "@/components/arcade-shell";
import { FOCUS } from "@/components/arcade-styles";
import { socialLinks } from "@/lib/social-config";
import { cn } from "cn";
import { OpenTables } from "./open-tables";

export const metadata: Metadata = {
  title: "En ce moment",
  description:
    "Janeiro Hurley, le concepteur de Game Arena, et les tables ouvertes en ce moment.",
};

const LILITA = "font-(family-name:--font-lilita)";

/** Every size follows `--d`, the diameter of the circle. */
function Portrait() {
  return (
    <div className="relative mx-auto mt-[calc(var(--d)*0.1)] size-(--d)">
      <div className="absolute inset-0 rounded-full bg-white p-[1.8%] shadow-[0_18px_40px_#14102b66]">
        <div className="size-full rounded-full bg-[conic-gradient(#f6b71c_25%,#1f7fe0_0_50%,#e23a2b_0_75%,#12a35a_0)]" />
      </div>

      {/* Follows the circle at the bottom, open at the top for the head:
          38.46% of this 130% box is the radius of the circle. */}
      <div className="absolute inset-x-[1.8%] bottom-[1.8%] h-[125.32%] overflow-hidden rounded-b-[50%_38.46%]">
        <Image
          src="/concepter.png"
          alt="Janeiro Hurley"
          width={2048}
          height={2048}
          loading="eager"
          fetchPriority="high"
          sizes="(min-width: 1024px) 560px, 300px"
          className="absolute bottom-0 left-1/2 w-[116%] max-w-none -translate-x-1/2"
        />
      </div>

      <Image
        src="/home/pawn-green.svg"
        alt=""
        width={80}
        height={110}
        className="absolute bottom-[-2%] left-[-7%] h-auto w-[18%]"
      />
      <Image
        src="/home/pawn-yellow.svg"
        alt=""
        width={80}
        height={110}
        className="absolute bottom-[6%] right-[-9%] h-auto w-[16%]"
      />
      <Image
        src="/home/dice.svg"
        alt=""
        width={100}
        height={104}
        className="absolute right-[-6%] top-[10%] h-auto w-[16%]"
      />
    </div>
  );
}

function Socials() {
  return (
    <ul
      aria-label="Réseaux sociaux de Janeiro Hurley"
      className="mt-5 flex flex-wrap justify-center gap-2 md:grid md:grid-cols-3 md:gap-3 lg:mt-7"
    >
      {socialLinks.map(({ name, href, src }) => (
        <li key={name}>
          <a
            href={href}
            target="_blank"
            rel="noreferrer"
            className={cn(
              "flex size-[49px] items-center justify-center gap-2.5 rounded-2xl bg-white font-semibold text-[#14102b] shadow-[0_4px_0_#a79fc9] transition-transform hover:-translate-y-0.5 motion-reduce:transition-none motion-reduce:hover:translate-y-0 md:h-[50px] md:w-full md:px-4",
              FOCUS,
            )}
          >
            <Image
              src={src}
              alt=""
              width={24}
              height={24}
              className="size-6 object-contain"
            />
            <span className="sr-only md:not-sr-only">{name}</span>
          </a>
        </li>
      ))}
    </ul>
  );
}

export default function CommunityPage() {
  return (
    <ArcadeShell>
      <section
        id="creator"
        className="mx-auto grid w-full max-w-[1520px] flex-1 content-center justify-items-center px-4 pb-8 pt-3 text-center [--d:244px] md:[--d:340px] lg:grid-cols-[47%_1fr] lg:justify-items-start lg:gap-x-11 lg:px-10 lg:pb-7 lg:pt-0 lg:text-left lg:[--d:min(34vw,54svh,560px)] xl:px-16"
      >
        <div className="lg:col-start-2 lg:self-end">
          <p
            lang="en"
            className={cn(
              LILITA,
              "text-[22px] text-[#ffd54a] md:text-[28px] lg:text-[34px]",
            )}
          >
            Behind Game Arena
          </p>
          <h1
            className={cn(
              LILITA,
              "text-[44px] leading-[0.92] md:text-[64px] lg:text-[min(7.8vw,12.5svh,112px)]",
            )}
          >
            Janeiro <br className="hidden lg:block" />
            Hurley
          </h1>
        </div>

        <div className="lg:col-start-1 lg:row-span-2 lg:row-start-1 lg:self-center lg:justify-self-center">
          <Portrait />
        </div>

        <div className="mt-5 lg:col-start-2 lg:self-start">
          <p className="text-xl font-semibold lg:text-2xl">
            Le concepteur de Game Arena
          </p>
          <p className="mt-2 hidden max-w-[560px] text-lg text-[#d9d0ff] md:block">
            Une idée simple : trouver un jeu, trouver quelqu’un, et jouer tout
            de suite, sur tous les appareils.
          </p>
          <Socials />
        </div>
      </section>

      <section
        aria-labelledby="tables"
        className="border-t border-white/10 bg-[#1a1045]/70"
      >
        <div className="mx-auto w-full max-w-[1520px] px-4 pb-8 pt-4 lg:px-10 xl:px-16">
          <div className="mb-3 flex flex-wrap items-baseline gap-x-4">
            <h2 id="tables" className={cn(LILITA, "text-[28px]")}>
              En ce moment
            </h2>
            <p className="text-[#d9d0ff]">Les tables ouvertes</p>
            <Link
              href="/parties"
              className={cn(FOCUS, "rounded font-bold text-[#ffd54a] hover:underline md:ml-auto")}
            >
              Voir toutes les parties
            </Link>
          </div>
          <OpenTables />
        </div>
      </section>
    </ArcadeShell>
  );
}
