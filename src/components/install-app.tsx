"use client";

import { useState } from "react";
import Image from "next/image";
import { X } from "lucide-react";

import { ARCADE_FONTS } from "@/components/arcade-fonts";
import { BUTTON_YELLOW, FOCUS } from "@/components/arcade-styles";
import { CardButton, FrameCard } from "@/components/game-frame/frame-card";
import { useMedia } from "@/games/ikibuguzo/use-media";
import { useStoredText, writeText } from "@/lib/games/stored-text";
import { askInstall, useInstallWay, type InstallWay } from "@/lib/install";
import { cn } from "cn";

/** The invitation was answered, yes or no: it never comes back. */
const ANSWERED = "arena:install";

const STEPS: Record<Exclude<InstallWay, "prompt">, string[]> = {
  ios: ["Touche le bouton Partager du navigateur.", "Choisis « Sur l’écran d’accueil ».", "Touche « Ajouter »."],
  menu: ["Touche les trois points du navigateur.", "Choisis « Ajouter à l’écran d’accueil ».", "Touche « Ajouter »."],
};

function useInstall() {
  const way = useInstallWay();
  const [open, setOpen] = useState(false);

  function install() {
    if (way !== "prompt") return setOpen(true);
    writeText(ANSWERED, "1");
    void askInstall().catch((error: unknown) => console.error("[install]", error));
  }
  function close() {
    writeText(ANSWERED, "1");
    setOpen(false);
  }

  const steps = open && way && way !== "prompt" && (
    <FrameCard
      className={ARCADE_FONTS}
      title="Installer Game Arena"
      onClose={close}
      actions={
        <CardButton main onClick={close}>
          J’ai compris
        </CardButton>
      }
    >
      <ol className="list-decimal space-y-2 pl-6 text-left">
        {STEPS[way].map((step) => (
          <li key={step}>{step}</li>
        ))}
      </ol>
    </FrameCard>
  );
  return { way, install, steps };
}

/** At the foot of the pages, for whoever looks for it. Nothing once the site is installed. */
export function InstallLink() {
  const { way, install, steps } = useInstall();
  if (!way) return null;
  return (
    <>
      <button
        type="button"
        onClick={install}
        className={cn("flex min-h-11 cursor-pointer items-center underline-offset-4 hover:text-white hover:underline", FOCUS)}
      >
        Installer l’application
      </button>
      {steps}
    </>
  );
}

/** On the home page of a phone, until it is answered once. */
export function InstallInvite() {
  const { way, install, steps } = useInstall();
  const touch = useMedia("(pointer: coarse)");
  const answered = useStoredText(ANSWERED) !== null;
  if (!way || !touch || answered) return null;
  return (
    <aside
      aria-label="Installer l’application"
      className="relative z-10 mx-auto flex w-[calc(100%-2rem)] max-w-[460px] items-center gap-2.5 rounded-2xl bg-[#fffdf7] py-2 pr-1 pl-2.5 text-[15px] leading-[1.2] text-[#14102b]"
    >
      <Image src="/icons/icon-192.png" alt="" width={40} height={40} className="shrink-0" />
      <p className="min-w-0 flex-1 font-bold">Game Arena sur ton écran d’accueil</p>
      <button
        type="button"
        onClick={install}
        className={cn(
          BUTTON_YELLOW,
          "mb-1 min-h-11 shrink-0 cursor-pointer rounded-xl px-4 font-(family-name:--font-lilita) text-[17px] shadow-[0_4px_0_#b87c00] outline-[#5b3fd0] focus-visible:outline-3",
        )}
      >
        Installer
      </button>
      <button
        type="button"
        aria-label="Ne plus proposer"
        onClick={() => writeText(ANSWERED, "1")}
        className="grid size-11 shrink-0 cursor-pointer place-items-center rounded-xl outline-[#5b3fd0] focus-visible:outline-3"
      >
        <X aria-hidden className="size-5" />
      </button>
      {steps}
    </aside>
  );
}
