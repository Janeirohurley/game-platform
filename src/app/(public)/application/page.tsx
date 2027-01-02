import { statSync } from "node:fs";
import { join } from "node:path";
import type { Metadata } from "next";
import Image from "next/image";
import { CircleUser, Download, Maximize, RefreshCw, ShieldAlert } from "lucide-react";

import ArcadeShell from "@/components/arcade-shell";
import { BUTTON, BUTTON_YELLOW } from "@/components/arcade-styles";
import { BOX_SIZE, BoxFace } from "@/components/game-box";
import { InstallButton } from "@/components/install-app";
import { CARD_TITLE, LILITA } from "@/components/wallet/wallet-shared";
import { getGameBySlug } from "@/lib/games/registry";
import { preview, SITE_URL } from "@/lib/previews/preview";
import { cn } from "cn";
import { BoardEnd, SCENES } from "./drawings";

export const metadata: Metadata = {
  title: "Télécharger l’application",
  description: "Installe Game Arena sur ton téléphone : les jeux en plein écran, à un doigt de toi.",
  ...preview("/apercus/application.jpg", "Télécharge l’application Game Arena"),
};

/** Made by android-app/signer.sh. Read while the site is built: the page never announces a wrong size. */
const APK = "game-arena.apk";
const SIZE = (statSync(join(process.cwd(), "public", APK)).size / 1e6).toLocaleString("fr-FR", { maximumFractionDigits: 1 });

const ANDROID = [
  { text: "Touche « Télécharger », puis ouvre le fichier reçu.", Scene: SCENES.Download, color: "bg-[#5b3fd0]" },
  { text: "Si Android le demande, autorise ton navigateur à installer des applications.", Scene: SCENES.Allow, color: "bg-[#f6b71c]" },
  { text: "Touche « Installer ». Le dé arrive sur ton téléphone.", Scene: SCENES.Arrive, color: "bg-[#e23a2b]" },
];
const IPHONE = [
  { text: "Ouvre cette page dans Safari.", Scene: SCENES.Open, color: "bg-[#12a35a]" },
  { text: "Touche le bouton Partager.", Scene: SCENES.Share, color: "bg-[#f6b71c]" },
  { text: "Choisis « Sur l’écran d’accueil », puis « Ajouter ».", Scene: SCENES.Add, color: "bg-[#5b3fd0]" },
];
const WHY = [
  { text: "Plein écran, sans barre d’adresse", Icon: Maximize },
  { text: "Le même compte et les mêmes points", Icon: CircleUser },
  { text: "Les nouveautés arrivent toutes seules", Icon: RefreshCw },
];

const CARD = "flex flex-col overflow-hidden rounded-[24px] bg-[#fffdf7] shadow-[0_10px_26px_#14102b80] lg:rounded-[28px]";
const BAND = cn(CARD_TITLE, "px-5 pt-4 pb-3.5 text-white lg:px-7 lg:pt-5 lg:pb-4");

function Steps({ steps }: { steps: typeof ANDROID }) {
  return (
    <ol className="grid gap-4">
      {steps.map(({ text, Scene, color }, index) => (
        <li key={text} className="grid grid-cols-[108px_1fr] max-[359px]:grid-cols-[84px_1fr] items-center gap-4 text-base leading-[22px] lg:grid-cols-[132px_1fr] lg:gap-5 lg:text-[18px] lg:leading-[25px]">
          <span aria-hidden="true" className={cn("relative block h-[83px] rounded-[18px] lg:h-[101px]", color)}>
            <Scene />
            <span className={cn(LILITA, "absolute -top-1.5 -left-1.5 grid size-8 place-items-center rounded-full border-[3px] border-[#fffdf7] bg-[#ffd54a] text-[17px] leading-none text-[#14102b]")}>
              {index + 1}
            </span>
          </span>
          {text}
        </li>
      ))}
    </ol>
  );
}

const BOXES = [
  { slug: "ludo", className: "-rotate-10 translate-x-3 translate-y-2" },
  { slug: "rally", className: "z-10 -translate-y-1" },
  { slug: "chess", className: "rotate-10 -translate-x-3 translate-y-2" },
];

/** Game Arena open on the whole screen, and the dice which jumps out of it. */
const Phone = () => (
  <div aria-hidden="true" className="relative w-[236px] rotate-4 lg:w-[272px]">
    <div className="rounded-[38px] bg-[#14102b] p-2.5 shadow-[0_22px_50px_#0b0524b3]">
      <div className="relative flex h-[440px] flex-col items-center overflow-hidden rounded-[29px] bg-[#33207a] bg-[radial-gradient(circle_at_50%_45%,#5b3fd0,#33207a_60%,#1f1250)] pt-6 lg:h-[500px]">
        <span className={cn(LILITA, "flex items-center gap-1.5 text-[15px] whitespace-nowrap")}>
          <Image src="/home/dice.svg" alt="" width={20} height={20} className="size-5" />
          Game Arena
        </span>
        <span className={cn(LILITA, "mt-7 text-center text-[38px] leading-[.95] lg:mt-9 lg:text-[44px]")}>
          On joue
          <br />à quoi&nbsp;?
        </span>
        <span className="mt-8 flex justify-center [--box:78px] lg:mt-10 lg:[--box:90px]">
          {BOXES.map(({ slug, className }) => (
            <span key={slug} className={cn(BOX_SIZE, "block", className)}>
              <BoxFace game={getGameBySlug(slug)!} />
            </span>
          ))}
        </span>
        <span className="absolute inset-x-0 bottom-0 flex h-[58px] w-full items-center justify-around bg-[#14102b] px-5">
          <span className="size-5 rounded-md bg-white/35" />
          <span className={cn(LILITA, "-mt-7 grid size-[50px] place-items-center rounded-full border-4 border-[#14102b] bg-[#ffd54a] text-[28px] leading-none text-[#14102b]")}>+</span>
          <span className="size-5 rounded-full bg-white/35" />
        </span>
      </div>
    </div>
    <Image src="/icons/icon-192.png" alt="" width={192} height={192} className="absolute top-[86px] -left-[62px] w-[112px] -rotate-12 lg:top-[96px] lg:-left-[84px] lg:w-[144px]" />
  </div>
);

export default function ApplicationPage() {
  return (
    <ArcadeShell>
      <div className="mx-auto grid w-full max-w-[1120px] flex-1 grid-cols-1 content-start gap-7 px-4 pt-3 pb-8 md:pt-12 lg:gap-10 lg:px-10">
        <section className="grid grid-cols-1 justify-items-center overflow-hidden rounded-[28px] bg-[#0f6b74] bg-[radial-gradient(circle_at_76%_50%,#3fb3b8,transparent_46%)] px-5 pt-8 text-center shadow-[0_9px_0_#0a474d] md:grid-cols-[1fr_auto] md:items-center md:gap-10 md:overflow-visible md:px-10 md:pt-0 md:text-left lg:rounded-[36px] lg:px-14">
          <div className="w-full md:py-10">
            <h1 className={cn(LILITA, "text-[42px] leading-[.98] text-balance lg:text-[66px]")}>Game Arena sur ton téléphone</h1>
            <ul className="mx-auto mt-6 grid w-fit gap-3 text-left text-base leading-6 font-medium md:mx-0 lg:text-[19px]">
              {WHY.map(({ text, Icon }) => (
                <li key={text} className="flex items-center gap-3">
                  <span aria-hidden="true" className="grid size-9 shrink-0 place-items-center rounded-full bg-white text-[#0f6b74]">
                    <Icon className="size-5" strokeWidth={2.4} />
                  </span>
                  {text}
                </li>
              ))}
            </ul>
            <a
              href={`/${APK}`}
              download
              className={cn(BUTTON, BUTTON_YELLOW, "mx-auto mt-8 h-[66px] w-full max-w-[360px] gap-3 text-[27px] md:mx-0")}
            >
              <Download aria-hidden="true" className="size-7" strokeWidth={2.8} />
              Télécharger
            </a>
            <p className="mt-4 text-[15px]">Pour Android 7 ou plus récent, {SIZE}&nbsp;Mo</p>
          </div>
          <div className="mt-9 -mb-[190px] translate-x-5 md:-mt-10 md:mb-6 md:translate-x-0">
            <Phone />
          </div>
        </section>

        <div className="grid grid-cols-1 gap-6 text-[#14102b] md:grid-cols-2">
          <section className={CARD}>
            <h2 className={cn(BAND, "bg-[#12a35a]")}>Sur Android</h2>
            <div className="p-5 lg:p-7">
              <Steps steps={ANDROID} />
              <p className="mt-5 flex gap-3 rounded-2xl bg-[#fff0bf] p-4 text-[15px] leading-[22px] text-[#6b4700]">
                <ShieldAlert aria-hidden="true" className="size-6 shrink-0" />
                <span className="min-w-0 wrap-anywhere">
                  Android prévient pour toute application qui ne vient pas du Play Store. Télécharge celle-ci seulement ici, sur {new URL(SITE_URL).host}.
                </span>
              </p>
              <InstallButton />
            </div>
          </section>
          <section className={CARD}>
            <h2 className={cn(BAND, "bg-[#1f7fe0]")}>Sur iPhone</h2>
            <div className="flex flex-1 flex-col p-5 lg:p-7">
              <Steps steps={IPHONE} />
              <BoardEnd className="mt-auto hidden w-full pt-5 md:block" />
            </div>
          </section>
        </div>
      </div>
    </ArcadeShell>
  );
}
