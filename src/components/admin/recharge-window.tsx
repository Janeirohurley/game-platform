"use client";

import { useState } from "react";

import { rechargeBudgetAction } from "@/lib/admin/budget-actions";
import { parseInteger } from "@/lib/admin/url-params";
import { newId } from "@/lib/new-id";
import { cn } from "cn";
import { AdminIcon } from "./icons";
import { Modal, ModalActions, useAdminAction } from "./modal";
import { BUTTON_YELLOW, Choices, count, FIELD, HINT, LABEL, points, TALL } from "./ui";

export function RechargeButton({ balance }: { balance: number }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={cn(BUTTON_YELLOW, TALL, "max-lg:w-full lg:mt-1")}>
        <AdminIcon name="add" />
        Recharger le budget
      </button>
      {open && <RechargeWindow balance={balance} onClose={() => setOpen(false)} />}
    </>
  );
}

/** The only place where points are made, or taken away for good. */
function RechargeWindow({ balance, onClose }: { balance: number; onClose: () => void }) {
  // One key as long as the window is open: sent twice, it recharges once.
  const [idempotencyKey] = useState(newId);
  const [direction, setDirection] = useState<"add" | "remove">("add");
  const [text, setText] = useState("");
  const [reason, setReason] = useState("");
  const { pending, error, run } = useAdminAction({ inWindow: true });

  const amount = parseInteger(text);
  const known = Number.isSafeInteger(amount) && amount > 0;
  const after = balance + (direction === "add" ? amount : -amount);
  const problem =
    text.trim() && !known
      ? "Écris un nombre entier, plus grand que 0."
      : known && after < 0
        ? `Impossible : le budget n’a que ${points(balance)}.`
        : null;

  return (
    <Modal title="Recharger le budget" subtitle={<strong className="font-semibold">Il reste {points(balance)}</strong>} onClose={onClose}>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void run(() => rechargeBudgetAction({ amount, direction, reason: reason.trim(), idempotencyKey }), onClose);
        }}
      >
        <Choices
          label="Recharger ou enlever"
          hideLabel
          className="mt-5"
          value={direction}
          onChange={setDirection}
          options={[
            { value: "add", label: "Recharger" },
            { value: "remove", label: "Enlever" },
          ]}
        />
        <label htmlFor="budget-amount" className={cn(LABEL, "mt-5")}>
          Combien de points ?
        </label>
        <input
          id="budget-amount"
          inputMode="numeric"
          autoComplete="off"
          value={text}
          onChange={(event) => setText(event.target.value)}
          aria-invalid={problem !== null}
          aria-describedby="budget-after"
          className={cn(FIELD, "mt-2 h-[50px]")}
        />
        <label htmlFor="budget-reason" className={cn(LABEL, "mt-5")}>
          Pourquoi ?
        </label>
        <textarea
          id="budget-reason"
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          placeholder={direction === "add" ? "Budget du mois de janvier" : "Recharge de trop"}
          maxLength={240}
          required
          className={cn(FIELD, "mt-2 block h-[78px] py-3")}
        />
        <p className={cn(HINT, "mt-1.5")}>Une recharge n’est ni un gain ni une perte. Elle est écrite dans le journal, à ton nom.</p>
        <p
          id="budget-after"
          aria-live="polite"
          className={cn(
            "mt-2.5 flex min-h-[46px] items-center justify-between gap-3 rounded-xl px-4 py-2 text-[15.5px] leading-5 font-semibold",
            problem ? "bg-[#fde8e5] text-[#a92318]" : "bg-[#e2f5ea] text-[#0a7540]",
          )}
        >
          {problem ?? (
            <>
              Nouveau budget <strong className="text-[17px] whitespace-nowrap">{points(after)}</strong>
            </>
          )}
        </p>
        <ModalActions onClose={onClose} pending={pending} error={error} disabled={!known || problem !== null || reason.trim().length < 3}>
          {direction === "add" ? "Recharger" : "Enlever"} {known && count(amount)}
        </ModalActions>
      </form>
    </Modal>
  );
}
