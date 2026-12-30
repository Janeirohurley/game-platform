"use client";

import { useState } from "react";

import { receiveDepositAction, refuseDepositAction } from "@/lib/admin/deposit-actions";
import { cn } from "cn";
import { Modal, ModalActions, useAdminAction } from "./modal";
import { BUTTON_PINK, BUTTON_YELLOW, ofName, SMALL } from "./ui";
import { RefuseWindow } from "./withdrawal-row-actions";

interface Deposit {
  id: string;
  name: string;
  money: string;
  points: string;
  reference: string;
  payer: string;
}

export function DepositRowActions(deposit: Deposit) {
  const [open, setOpen] = useState<"receive" | "refuse" | null>(null);
  const close = () => setOpen(null);
  return (
    <div className="grid grid-cols-2 gap-2 lg:flex lg:justify-end">
      <button type="button" onClick={() => setOpen("refuse")} className={cn(BUTTON_PINK, SMALL)}>
        Refuser
      </button>
      <button type="button" onClick={() => setOpen("receive")} className={cn(BUTTON_YELLOW, SMALL)}>
        Argent reçu
      </button>
      {open === "receive" && <ReceiveWindow deposit={deposit} onClose={close} />}
      {open === "refuse" && (
        <RefuseWindow
          title={`Refuser le dépôt ${ofName(deposit.name)} ?`}
          subtitle="Aucun point n’est donné. La référence pourra être renvoyée."
          placeholder="Aucun argent reçu avec cette référence…"
          name={deposit.name}
          refuse={(reason) => refuseDepositAction(deposit.id, reason)}
          onClose={close}
        >
          Refuser
        </RefuseWindow>
      )}
    </div>
  );
}

/** The points leave at once and do not come back: one last look at the phone. */
function ReceiveWindow({ deposit, onClose }: { deposit: Deposit; onClose: () => void }) {
  const { pending, error, run } = useAdminAction({ inWindow: true });
  const facts = [
    ["Argent", deposit.money],
    ["Référence", deposit.reference],
    ["Depuis", deposit.payer],
  ];
  return (
    <Modal title="Cet argent est arrivé ?" subtitle="Regarde ton téléphone, pas une capture d’écran." onClose={onClose}>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void run(() => receiveDepositAction(deposit.id), onClose);
        }}
      >
        <dl className="mt-5 grid gap-2 rounded-xl bg-[#f1edfb] px-4 py-3">
          {facts.map(([label, value]) => (
            <div key={label} className="flex justify-between gap-4">
              <dt className="text-[#6b6380]">{label}</dt>
              <dd className="min-w-0 text-right font-bold break-words">{value}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-3 text-[15.5px] leading-6">
          {deposit.name} recevra <strong>{deposit.points}</strong> tout de suite.
        </p>
        <ModalActions onClose={onClose} pending={pending} error={error}>
          Oui, argent reçu
        </ModalActions>
      </form>
    </Modal>
  );
}
