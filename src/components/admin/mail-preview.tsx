"use client";

import { useState } from "react";

import { LEGAL } from "@/lib/legal";
import { mailReason, MAILS } from "@/lib/mails/kinds";
import { cn } from "cn";
import { Modal } from "./modal";
import { HINT, LILITA, LINK } from "./ui";

/** The words of one mail, with an example. */
export function MailPreview({ kind }: { kind: string }) {
  const [shown, setShown] = useState(false);
  const mail = MAILS[kind];
  const example = mail.example ?? {};
  const reason = mailReason(mail, example);
  return (
    <>
      <button type="button" onClick={() => setShown(true)} aria-label={`Lire le mail : ${mail.when}`} className={cn(LINK, "min-h-11 cursor-pointer px-2 text-[15px]")}>
        Lire
      </button>
      {shown && (
        <Modal title={mail.when} subtitle="Le mail que la personne reçoit. C’est un exemple." onClose={() => setShown(false)}>
          <div className="mt-4 rounded-2xl bg-[#33207a] p-3.5">
            <div className="rounded-2xl bg-[#fffdf7] p-5 text-base leading-6">
              <h3 className={cn(LILITA, "text-[23px] leading-7")}>{mail.title}</h3>
              <p className="mt-3">Bonjour Kevin,</p>
              <p className="mt-2">{mail.text(example)}</p>
              {reason && (
                <div className="mt-4 rounded-2xl bg-[#ece7f7] px-4 py-3">
                  <p className="text-[15px] font-bold">Pourquoi</p>
                  <p className="text-[15px] text-[#5f5775]">{reason}</p>
                </div>
              )}
              {mail.link && (
                <p className={cn(LILITA, "mt-4 rounded-2xl bg-[#fcc62f] py-3 text-center text-lg shadow-[0_4px_0_#b87c00]")}>{mail.link[1]}</p>
              )}
              <p className={cn(HINT, "mt-5 wrap-anywhere")}>Une question ? Écris-nous : {LEGAL.contact}</p>
            </div>
          </div>
          {mail.reason && <p className={cn(HINT, "mt-3")}>« Pourquoi » est le texte que tu écris au moment de l’action.</p>}
        </Modal>
      )}
    </>
  );
}
