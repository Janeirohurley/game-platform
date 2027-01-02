import { statSync } from "node:fs";
import { join } from "node:path";
import type { Metadata } from "next";
import Image from "next/image";

import ArcadeShell from "@/components/arcade-shell";
import { BUTTON, BUTTON_YELLOW } from "@/components/arcade-styles";
import { InstallButton } from "@/components/install-app";
import { CARD, CARD_TITLE, LILITA } from "@/components/wallet/wallet-shared";
import { SITE_URL } from "@/lib/previews/preview";
import { cn } from "cn";

export const metadata: Metadata = {
  title: "L’application",
  description: "Installe Game Arena sur ton téléphone : les jeux en plein écran, à un doigt de toi.",
};

/** Made by android-app/signer.sh. Read while the site is built: the page never announces a wrong size. */
const APK = "game-arena.apk";
const SIZE = (statSync(join(process.cwd(), "public", APK)).size / 1e6).toLocaleString("fr-FR", { maximumFractionDigits: 1 });

const ANDROID = [
  "Touche « Télécharger », puis ouvre le fichier reçu.",
  "Si Android le demande, autorise ton navigateur à installer des applications.",
  "Touche « Installer ». Le dé arrive sur ton téléphone.",
];
const IPHONE = ["Ouvre cette page dans Safari.", "Touche le bouton Partager.", "Choisis « Sur l’écran d’accueil », puis « Ajouter »."];
const WHY = ["Plein écran, sans barre d’adresse", "Le même compte et les mêmes points", "Les nouveautés arrivent toutes seules"];

function Steps({ steps }: { steps: string[] }) {
  return (
    <ol className="mt-4 grid gap-3">
      {steps.map((step, index) => (
        <li key={step} className="flex items-center gap-3 text-base leading-[22px] lg:text-[17px]">
          <span aria-hidden="true" className="grid size-8 shrink-0 place-items-center rounded-full bg-[#ffd54a] font-bold">
            {index + 1}
          </span>
          {step}
        </li>
      ))}
    </ol>
  );
}

/** The dice where it will be: among the others, on the first screen of a phone. */
const Phone = () => (
  <div aria-hidden="true" className="w-[210px] rounded-[34px] bg-[#14102b] p-2.5 shadow-[0_18px_44px_#0b0524cc] lg:w-[270px]">
    <div className="grid grid-cols-3 content-start gap-x-4 gap-y-5 rounded-[25px] bg-linear-to-b from-[#1f7fe0] to-[#12a35a] px-5 pt-9 pb-7">
      {Array.from({ length: 12 }, (_, place) =>
        place === 4 ? (
          <span key={place} className="relative -m-2.5 grid justify-items-center">
            <Image src="/icons/icon-192.png" alt="" width={96} height={96} className="w-full" />
          </span>
        ) : (
          <span key={place} className="aspect-square rounded-[30%] bg-white/25" />
        ),
      )}
    </div>
  </div>
);

export default function ApplicationPage() {
  return (
    <ArcadeShell>
      <div className="mx-auto grid w-full max-w-[1120px] flex-1 content-start gap-6 px-4 pt-4 pb-8 lg:gap-9 lg:px-10 lg:pt-8">
        <section className="grid items-center justify-items-center gap-7 text-center md:grid-cols-[1fr_auto] md:justify-items-start md:gap-12 md:text-left">
          <div>
            <h1 className={cn(LILITA, "text-[40px] leading-none text-balance lg:text-[64px]")}>Game Arena sur ton téléphone</h1>
            <ul className="mt-5 grid gap-2 text-[17px] leading-6 text-[#ebe5ff] lg:text-[19px]">
              {WHY.map((reason) => (
                <li key={reason}>{reason}</li>
              ))}
            </ul>
            <a
              href={`/${APK}`}
              download
              className={cn(BUTTON, BUTTON_YELLOW, "mx-auto mt-6 h-[62px] w-full max-w-[340px] text-[25px] md:mx-0")}
            >
              Télécharger
            </a>
            <p className="mt-4 text-[15px] text-[#d9d0ff]">Pour Android 7 ou plus récent, {SIZE}&nbsp;Mo</p>
          </div>
          <Phone />
        </section>
        <div className="grid items-start gap-4 text-[#14102b] md:grid-cols-2 lg:gap-6">
          <section className={cn(CARD, "p-5 lg:p-7")}>
            <h2 className={CARD_TITLE}>Sur Android</h2>
            <Steps steps={ANDROID} />
            <p className="mt-4 text-[15px] leading-[22px] text-[#6b6380]">
              Android prévient pour toute application qui ne vient pas du Play Store. Télécharge celle-ci seulement ici, sur {new URL(SITE_URL).host}.
            </p>
            <InstallButton />
          </section>
          <section className={cn(CARD, "p-5 lg:p-7")}>
            <h2 className={CARD_TITLE}>Sur iPhone</h2>
            <Steps steps={IPHONE} />
          </section>
        </div>
      </div>
    </ArcadeShell>
  );
}
