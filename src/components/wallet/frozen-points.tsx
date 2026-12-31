"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { Lock } from "lucide-react";

import { FOCUS } from "@/components/arcade-styles";
import { CardButton, CardLink, FrameCard } from "@/components/game-frame/frame-card";
import { effectsOn } from "@/lib/game-effects";
import { LEGAL } from "@/lib/legal";
import { socialLinks } from "@/lib/social-config";
import { playSound, sounds } from "@/lib/sounds";
import { walletApi } from "@/lib/wallet/api-client";
import { cn } from "cn";
import { Frost, FrozenCoins } from "./frozen-coins";
import { CARD, errorText, LILITA } from "./wallet-shared";

/** The padlock was pressed: are the points free again? */
export async function pointsAreFree(): Promise<boolean> {
  try {
    return (await walletApi.overview()).wallet.status === "active";
  } catch (error) {
    throw new Error(errorText(error));
  }
}

/** Under the drawing: pressing the padlock is not something to guess. */
export function TouchLock({ className }: { className?: string }) {
  return <p className={cn("text-[15px] leading-5 font-semibold", className)}>Touche le cadenas pour vérifier si c’est fini.</p>;
}

const CANNOT = "Pour le moment, tu ne peux pas acheter, retirer ou payer une partie. Tu peux encore jouer gratuitement.";

/** What the administrator wrote. */
export function Why({ reason }: { reason: string | null }) {
  return (
    reason && (
      <div className="mt-4 rounded-2xl bg-[#fde8e5] px-4 py-3 text-left">
        <p className="text-sm font-bold text-[#a92318]">Pourquoi</p>
        <p className="text-base leading-6 font-semibold wrap-anywhere text-[#14102b]">{reason}</p>
      </div>
    )
  );
}

export function WriteToUs() {
  return (
    <>
      <p className="mt-4 font-bold text-[#14102b]">Une question ? Écris-nous.</p>
      <a
        href={`mailto:${LEGAL.contact}`}
        className={cn(FOCUS, "mt-1 inline-block rounded py-2 text-base font-semibold break-all text-[#5b3fd0] underline")}
      >
        {LEGAL.contact}
      </a>
    </>
  );
}

/** In place of the two buttons while an administrator holds the points. */
export function FrozenPoints({ reason }: { reason: string | null }) {
  return (
    <section className={cn(CARD, "mt-5 w-full max-w-[560px] py-5 text-center lg:mt-7 lg:py-7")}>
      <h2 className={cn(LILITA, "flex items-center justify-center gap-2.5 text-[23px] leading-7 lg:text-[29px]")}>
        <Lock aria-hidden="true" strokeWidth={2.6} className="size-6 shrink-0" />
        Tes points sont bloqués
      </h2>
      <p className="mt-2 text-base leading-6 text-[#6b6380] lg:text-[17px]">{CANNOT}</p>
      <Why reason={reason} />
      <WriteToUs />
      <ul aria-label="Nos réseaux" className="mt-2 flex flex-wrap justify-center gap-2">
        {socialLinks.map(({ name, href, src }) => (
          <li key={name}>
            <a
              href={href}
              target="_blank"
              rel="noreferrer"
              aria-label={name}
              title={name}
              className={cn(FOCUS, "flex size-11 items-center justify-center rounded-2xl bg-[#ece7f7] transition-colors hover:bg-[#ddd5f0]")}
            >
              <Image src={src} alt="" width={24} height={24} className="size-6 object-contain" />
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** When a card opens frozen. */
export function useFreezeSound() {
  useEffect(() => {
    // Without the animations nothing freezes slowly: only the refusal.
    const sound = effectsOn() ? "freeze" : "iceNo";
    // A closed card is silent, and the double mount of development plays once.
    const start = setTimeout(() => playSound(sound), 0);
    return () => {
      clearTimeout(start);
      sounds[sound].stop();
    };
  }, []);
}

/** When a table refuses points which are frozen: the screen freezes, and says why. */
export function FrozenAlert({ onClose, closeLabel = "Jouer gratuitement" }: { onClose?: () => void; closeLabel?: string }) {
  const [open, setOpen] = useState(true);
  const [reason, setReason] = useState<string | null>(null);

  useEffect(() => {
    let stale = false;
    // Without an answer the card still says what matters.
    walletApi.overview().then(({ wallet }) => !stale && setReason(wallet.frozenReason ?? null), () => {});
    return () => {
      stale = true;
    };
  }, []);
  useFreezeSound();

  if (!open) return null;
  const close = () => {
    setOpen(false);
    onClose?.();
  };
  return (
    <FrameCard
      className="max-w-[460px]"
      title="Tes points sont bloqués"
      image={
        <>
          <Frost />
          <FrozenCoins check={pointsAreFree} onFree={close} className="mt-6 mb-6 w-[min(300px,70vw)] lg:w-[360px]" />
        </>
      }
      onClose={close}
      actions={
        <>
          <CardLink main href="/wallet">
            Voir mes points
          </CardLink>
          <CardButton tone="mauve" onClick={close}>
            {closeLabel}
          </CardButton>
        </>
      }
    >
      <TouchLock className="mb-2 text-[#5b3fd0]" />
      <p>{CANNOT}</p>
      <Why reason={reason} />
      <WriteToUs />
    </FrameCard>
  );
}
