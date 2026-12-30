"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";

import { FrameCard } from "@/components/game-frame/frame-card";
import { BUTTON_MAUVE, LILITA } from "@/components/wallet/wallet-shared";
import { askDeletionAction } from "@/lib/account/actions";
import { LEGAL } from "@/lib/legal";
import { cn } from "cn";
import { CARD, DANGER, FOCUS_CARD, LINK_CARD } from "./profile-shared";

const TALL = "h-[52px] text-base lg:text-[17px]";

/** The last card of « Sécurité ». The mail is what really asks for the deletion. */
export function DeleteAccount({ gamerTag, className }: { gamerTag: string; className?: string }) {
  const [step, setStep] = useState<"closed" | "asking" | "sent">("closed");
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const same = typed.trim().toLowerCase() === gamerTag.toLowerCase();

  function close() {
    setStep("closed");
    setTyped("");
    setError("");
  }

  async function send(event: FormEvent) {
    event.preventDefault();
    if (busy || !same) return;
    setBusy(true);
    setError("");
    const result = await askDeletionAction(typed).catch(() => null);
    setBusy(false);
    if (result?.ok) setStep("sent");
    else setError(result?.message ?? "Ça n’a pas marché. Réessaie.");
  }

  return (
    <section className={cn(CARD, "py-5 lg:flex lg:items-center lg:justify-between lg:gap-8 lg:px-9 lg:py-[25px]", className)}>
      <div>
        <h2 className={cn(LILITA, "text-[22px] leading-7 lg:text-[26px] lg:leading-9")}>Supprimer mon compte</h2>
        <p className="mt-1 text-[14.5px] leading-5 font-medium text-[#6b6380] lg:text-[16.5px] lg:leading-6">
          Ton compte attend {LEGAL.deletionDays} jours, avec tes points. Tu peux revenir avant la fin.
        </p>
      </div>
      <button
        type="button"
        onClick={() => setStep("asking")}
        className={cn(
          FOCUS_CARD,
          "mt-3.5 h-11 w-full shrink-0 cursor-pointer rounded-[13px] bg-[#fde8e5] px-6 text-[15.5px] font-bold text-[#a92318] hover:bg-[#fbd6d1] lg:mt-0 lg:h-12 lg:w-auto lg:text-[17px]",
        )}
      >
        Supprimer mon compte
      </button>

      {step === "asking" && (
        <FrameCard title="Supprimer ton compte ?" onClose={close} className="max-w-[460px]">
          <ul className="grid gap-2.5 text-left text-[15.5px] leading-[22px]">
            <li>
              <strong className="text-[#14102b]">Pendant {LEGAL.deletionDays} jours,</strong> ton compte attend et tes
              points ne bougent pas. Reconnecte-toi pour tout garder.
            </li>
            <li>
              <strong className="text-[#14102b]">Après, on efface</strong> ton adresse mail, ton mot de passe, ton
              pseudo, ton profil et tes trophées. C’est définitif. Les points pas réclamés reviennent au site.
            </li>
            <li>
              <strong className="text-[#14102b]">On garde</strong> tes parties et tes mouvements de points, sans ton
              nom.{" "}
              <Link href="/privacy#suppression" className={LINK_CARD}>
                En savoir plus
              </Link>
            </li>
          </ul>
          <form onSubmit={send} className="mt-5 text-left">
            <label htmlFor="delete-name" className="block text-[15px] leading-5 font-semibold wrap-anywhere text-[#14102b]">
              Écris ton pseudo, {gamerTag}, pour continuer
            </label>
            <input
              id="delete-name"
              value={typed}
              onChange={(event) => setTyped(event.target.value)}
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              maxLength={64}
              className="mt-2 h-12 w-full rounded-[14px] border-2 border-[#dcd7ec] bg-white px-3.5 text-base text-[#14102b] outline-none focus:border-[#5b3fd0]"
            />
            {error && (
              <p role="alert" className="mt-3 rounded-xl bg-[#fde8e5] px-3.5 py-2.5 text-[15px] leading-5 font-semibold text-[#a92318]">
                {error}
              </p>
            )}
            <div className="mt-5 grid gap-3">
              <button type="submit" disabled={!same || busy} className={cn(DANGER, FOCUS_CARD, TALL)}>
                {busy ? "Un instant…" : "Recevoir le mail"}
              </button>
              <button type="button" onClick={close} className={cn(BUTTON_MAUVE, FOCUS_CARD, TALL)}>
                Garder mon compte
              </button>
            </div>
          </form>
        </FrameCard>
      )}

      {step === "sent" && (
        <FrameCard
          title="Regarde ta boîte mail"
          onClose={close}
          actions={
            <button type="button" onClick={close} className={cn(BUTTON_MAUVE, FOCUS_CARD, TALL)}>
              Fermer
            </button>
          }
        >
          On t’a envoyé un lien, valable 1 heure. Rien ne change tant que tu ne l’as pas confirmé.
        </FrameCard>
      )}
    </section>
  );
}
