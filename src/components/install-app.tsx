"use client";

import Image from "next/image";
import Link from "next/link";
import { X } from "lucide-react";

import { BUTTON_YELLOW, FOCUS } from "@/components/arcade-styles";
import { CardButton } from "@/components/game-frame/frame-card";
import { useMedia } from "@/games/ikibuguzo/use-media";
import { useStoredText, writeText } from "@/lib/games/stored-text";
import { askInstall, useInstallWay } from "@/lib/install";
import { cn } from "cn";

/** The invitation was answered, yes or no: it never comes back. */
const ANSWERED = "arena:install";
const answer = () => writeText(ANSWERED, "1");

/** At the foot of the pages. Nothing in the application itself. */
export function InstallLink() {
  if (!useInstallWay()) return null;
  return (
    <Link href="/application" className={cn("flex min-h-11 items-center underline-offset-4 hover:text-white hover:underline", FOCUS)}>
      Télécharger l’application
    </Link>
  );
}

/** On the page of the application, where the browser installs by itself. */
export function InstallButton() {
  if (useInstallWay() !== "prompt") return null;
  return (
    <div className="mt-4 grid">
      <CardButton
        onClick={() => {
          answer();
          void askInstall().catch((error: unknown) => console.error("[install]", error));
        }}
      >
        Installer depuis ce navigateur
      </CardButton>
    </div>
  );
}

/** On the home page of a phone, until it is answered once. */
export function InstallInvite() {
  const way = useInstallWay();
  const touch = useMedia("(pointer: coarse)");
  const answered = useStoredText(ANSWERED) !== null;
  if (!way || !touch || answered) return null;
  return (
    <aside
      aria-label="L’application"
      className="relative z-10 mx-auto flex w-[calc(100%-2rem)] max-w-[460px] items-center gap-2.5 rounded-2xl bg-[#fffdf7] py-2 pr-1 pl-2.5 text-[15px] leading-[1.2] text-[#14102b]"
    >
      <Image src="/icons/icon-192.png" alt="" width={40} height={40} className="shrink-0" />
      <p className="min-w-0 flex-1 font-bold">Joue mieux avec l’application</p>
      <Link
        href="/application"
        onClick={answer}
        className={cn(
          BUTTON_YELLOW,
          "mb-1 flex min-h-11 shrink-0 items-center rounded-xl px-4 font-(family-name:--font-lilita) text-[17px] shadow-[0_4px_0_#b87c00] outline-[#5b3fd0] focus-visible:outline-3",
        )}
      >
        Télécharger
      </Link>
      <button
        type="button"
        aria-label="Ne plus proposer"
        onClick={answer}
        className="grid size-11 shrink-0 cursor-pointer place-items-center rounded-xl outline-[#5b3fd0] focus-visible:outline-3"
      >
        <X aria-hidden className="size-5" />
      </button>
    </aside>
  );
}
