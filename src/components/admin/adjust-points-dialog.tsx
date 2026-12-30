"use client";

import { useState } from "react";

import { adjustPointsAction } from "@/lib/admin/points-actions";
import { parseInteger } from "@/lib/admin/url-params";
import { cn } from "cn";
import { Modal, ModalActions, useAdminAction } from "./modal";
import { Choices, count, FIELD, HINT, LABEL, ofName, points } from "./ui";

export interface PointsTarget {
  userId: string;
  name: string;
  balanceMinor: number;
}

/** Add or take points, with a reason. The new balance shows while typing. */
export function PointsWindow({
  target,
  start = "credit",
  onClose,
}: {
  target: PointsTarget;
  start?: "credit" | "debit";
  onClose: () => void;
}) {
  const [direction, setDirection] = useState(start);
  const [text, setText] = useState("");
  const [reason, setReason] = useState("");
  const { pending, error, run } = useAdminAction({ inWindow: true });

  const add = direction === "credit";
  const amount = parseInteger(text);
  const known = Number.isSafeInteger(amount) && amount > 0;
  const after = target.balanceMinor + (add ? amount : -amount);
  const problem =
    text.trim() && !known
      ? "Écris un nombre entier, plus grand que 0."
      : known && after < 0
        ? `Impossible : ${target.name} n’a que ${points(target.balanceMinor)}.`
        : null;

  return (
    <Modal title={`Points ${ofName(target.name)}`} subtitle={<strong className="font-semibold">Solde actuel : {points(target.balanceMinor)}</strong>} onClose={onClose}>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void run(
            () => adjustPointsAction({ targetUserId: target.userId, amount, direction, reason: reason.trim() }),
            onClose,
          );
        }}
      >
        <Choices
          label="Ajouter ou retirer"
          hideLabel
          className="mt-5"
          value={direction}
          onChange={setDirection}
          options={[
            { value: "credit", label: "Ajouter" },
            { value: "debit", label: "Retirer" },
          ]}
        />
        <label htmlFor="points-amount" className={cn(LABEL, "mt-5")}>
          Combien de points ?
        </label>
        <input
          id="points-amount"
          inputMode="numeric"
          autoComplete="off"
          value={text}
          onChange={(event) => setText(event.target.value)}
          aria-invalid={problem !== null}
          aria-describedby="points-after"
          className={cn(FIELD, "mt-2 h-[50px]")}
        />
        <label htmlFor="points-reason" className={cn(LABEL, "mt-5")}>
          Pourquoi ?
        </label>
        <textarea
          id="points-reason"
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          placeholder={add ? "Paiement reçu, sa référence : …" : "Erreur corrigée, laquelle : …"}
          maxLength={240}
          required
          className={cn(FIELD, "mt-2 block h-[78px] py-3")}
        />
        <p className={cn(HINT, "mt-1.5")}>{target.name} verra ce mouvement dans son historique.</p>
        <p
          id="points-after"
          aria-live="polite"
          className={cn(
            "mt-2.5 flex min-h-[46px] items-center justify-between gap-3 rounded-xl px-4 py-2 text-[15.5px] leading-5 font-semibold",
            problem ? "bg-[#fde8e5] text-[#a92318]" : "bg-[#e2f5ea] text-[#0a7540]",
          )}
        >
          {problem ?? (
            <>
              Nouveau solde <strong className="text-[17px]">{points(after)}</strong>
            </>
          )}
        </p>
        <ModalActions
          onClose={onClose}
          pending={pending}
          error={error}
          disabled={!known || problem !== null || reason.trim().length < 3}
        >
          {add ? "Ajouter" : "Retirer"} {known && count(amount)}
        </ModalActions>
      </form>
    </Modal>
  );
}
