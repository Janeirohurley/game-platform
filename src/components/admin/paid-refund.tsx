"use client";

import { useState } from "react";

import { refundPaidMatchAction } from "@/lib/admin/paid-actions";
import { cn } from "cn";
import { ModalActions, useAdminAction } from "./modal";
import { BUTTON_PINK, FIELD, HINT, LABEL } from "./ui";

/** For a stuck match only: a reason, then a second press. */
export function PaidRefund({ id, amount }: { id: string; amount: string }) {
  const [asking, setAsking] = useState(false);
  const [reason, setReason] = useState("");
  const { pending, error, run } = useAdminAction({ inWindow: true });

  if (!asking) {
    return (
      <div className="mt-4 rounded-[14px] bg-[#fde8e5] p-3.5">
        <p className="text-[15px] leading-5 font-semibold text-[#a92318]">Cette partie est bloquée.</p>
        <button type="button" onClick={() => setAsking(true)} className={cn(BUTTON_PINK, "mt-2.5 h-11 w-full bg-white text-base")}>
          Rendre toutes les entrées
        </button>
      </div>
    );
  }
  return (
    <form
      className="mt-4"
      onSubmit={(event) => {
        event.preventDefault();
        void run(() => refundPaidMatchAction(id, reason), () => setAsking(false));
      }}
    >
      <label htmlFor="refund-reason" className={LABEL}>
        Pourquoi ?
      </label>
      <textarea
        id="refund-reason"
        autoFocus
        required
        maxLength={240}
        value={reason}
        onChange={(event) => setReason(event.target.value)}
        placeholder="Le serveur est tombé pendant la partie…"
        className={cn(FIELD, "mt-2 block h-[78px] py-3")}
      />
      <p className={cn(HINT, "mt-1.5")}>Chacun reprend son entrée et lit ce texte dans son mail. Personne ne gagne. Tu ne pourras pas revenir en arrière.</p>
      <ModalActions danger onClose={() => setAsking(false)} pending={pending} error={error} disabled={reason.trim().length < 3}>
        Rendre {amount}
      </ModalActions>
    </form>
  );
}
