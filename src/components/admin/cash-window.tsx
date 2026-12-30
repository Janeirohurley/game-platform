"use client";

import { useState } from "react";

import { wide } from "@/components/wallet/wallet-shared";
import { addCashLineAction, openCashAction } from "@/lib/admin/cash-actions";
import { newId } from "@/lib/new-id";
import { formatMoney, parseMajorToMinor } from "@/lib/wallet/money";
import { cn } from "cn";
import { Modal, ModalActions, useAdminAction } from "./modal";
import { BLOCK, BUTTON_LILITA, Choices, FIELD, HINT, LABEL, TITLE } from "./ui";

/** In the smallest units. Null: this is not an amount. */
function readAmount(text: string, currency: string): number | null {
  if (/^0+$/.test(text.trim())) return 0;
  try {
    return parseMajorToMinor(text, currency);
  } catch {
    return null;
  }
}

/** Sales and paid withdrawals write themselves: this is for all the rest. */
export function CashWindow({ currency, onClose }: { currency: string; onClose: () => void }) {
  const [kind, setKind] = useState<"expense" | "income">("expense");
  const [text, setText] = useState("");
  const [reason, setReason] = useState("");
  // One for each opening of the window: a second click writes nothing.
  const [idempotencyKey] = useState(newId);
  const { pending, error, run } = useAdminAction({ inWindow: true });
  const amount = readAmount(text, currency) ?? 0;
  const wrong = text.trim() !== "" && amount === 0;

  return (
    <Modal title="Noter une ligne" subtitle="Les ventes et les retraits payés s’écrivent tout seuls." onClose={onClose}>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void run(() => addCashLineAction({ kind, amountMinor: amount, currency, reason, idempotencyKey }), onClose);
        }}
      >
        <Choices
          label="Dépense ou entrée"
          hideLabel
          className="mt-5"
          value={kind}
          onChange={setKind}
          options={[
            { value: "expense", label: "Dépense" },
            { value: "income", label: "Autre entrée" },
          ]}
        />
        <label htmlFor="cash-amount" className={cn(LABEL, "mt-5")}>
          Combien, en {currency} ?
        </label>
        <input
          id="cash-amount"
          inputMode="decimal"
          autoComplete="off"
          value={text}
          onChange={(event) => setText(event.target.value)}
          aria-invalid={wrong}
          aria-describedby={wrong ? "cash-amount-wrong" : undefined}
          className={cn(FIELD, "mt-2 h-[50px]")}
        />
        {wrong && (
          <p id="cash-amount-wrong" className={cn(HINT, "mt-1.5 font-semibold text-[#a92318]")}>
            Écris un montant plus grand que 0.
          </p>
        )}
        <label htmlFor="cash-reason" className={cn(LABEL, "mt-5")}>
          Pour quoi ?
        </label>
        <input
          id="cash-reason"
          autoComplete="off"
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          placeholder="Internet, hébergement, publicité…"
          minLength={3}
          maxLength={120}
          required
          aria-describedby="cash-reason-hint"
          className={cn(FIELD, "mt-2 h-[50px]")}
        />
        <p id="cash-reason-hint" className={cn(HINT, "mt-1.5")}>
          Une ligne ne s’efface pas. Pour corriger une erreur, note la ligne inverse.
        </p>
        <ModalActions onClose={onClose} pending={pending} error={error} disabled={amount === 0 || reason.trim().length < 3}>
          Noter {amount > 0 && wide(formatMoney(amount, currency))}
        </ModalActions>
      </form>
    </Modal>
  );
}

/** Before anything else: the money already there, which is not a gain. */
export function OpeningQuestion({ currency }: { currency: string }) {
  const [text, setText] = useState("");
  const { pending, run } = useAdminAction();
  const amount = readAmount(text, currency);

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        void run(() => openCashAction({ amountMinor: amount, currency }));
      }}
      className={cn(BLOCK, "max-w-[560px] px-4 pt-4 pb-6 lg:px-6")}
    >
      <h2 className={TITLE}>
        <label htmlFor="cash-opening">Combien d’argent as-tu déjà en caisse ?</label>
      </h2>
      <p id="cash-opening-hint" className="mt-1.5 text-[15px] leading-[22px] text-[#6b6380]">
        Compte tout l’argent du site que tu as maintenant, en {currency}. Si tu n’as rien, écris 0. Ce n’est pas un gain :
        c’est le départ. La mini-compta compte à partir de ce moment.
      </p>
      <input
        id="cash-opening"
        inputMode="decimal"
        autoComplete="off"
        value={text}
        onChange={(event) => setText(event.target.value)}
        aria-invalid={text.trim() !== "" && amount === null}
        aria-describedby="cash-opening-hint cash-opening-once"
        className={cn(FIELD, "mt-4 h-[50px]")}
      />
      <p id="cash-opening-once" className={cn(HINT, "mt-1.5")}>
        Vérifie bien : ce montant s’écrit une seule fois.
      </p>
      <button type="submit" disabled={amount === null || pending} className={cn(BUTTON_LILITA, "mt-5 h-[46px] w-full px-4")}>
        {pending ? "Un instant…" : amount === null ? "Commencer" : `Commencer avec ${wide(formatMoney(amount, currency))}`}
      </button>
    </form>
  );
}
