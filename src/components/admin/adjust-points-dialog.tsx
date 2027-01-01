"use client";

import { useEffect, useState } from "react";

import { readBudgetAction } from "@/lib/admin/budget-actions";
import { adjustPointsAction } from "@/lib/admin/points-actions";
import { parseInteger } from "@/lib/admin/url-params";
import { newId } from "@/lib/new-id";
import { currencyExponent } from "@/lib/wallet/currencies";
import { isAmountMinor, minorToMajorString, parseMajorToMinor } from "@/lib/wallet/money";
import { cn } from "cn";
import { Modal, ModalActions, useAdminAction } from "./modal";
import { Choices, count, FIELD, HINT, LABEL, ofName, points } from "./ui";

export interface PointsTarget {
  userId: string;
  name: string;
  balanceMinor: number;
  /** A robot only gives points back. */
  isBot?: boolean;
}

/** 0, which is refused, for anything but an amount of this currency. */
function parseMoney(text: string, currency: string): number {
  try {
    return parseMajorToMinor(text, currency);
  } catch {
    return 0;
  }
}

/** Points go from the site to a player, or come back: none are made here. */
export function PointsWindow({
  target,
  start = "credit",
  onClose,
}: {
  target: PointsTarget;
  start?: "credit" | "debit";
  onClose: () => void;
}) {
  // One key as long as the window is open: sent twice, it sells once.
  const [idempotencyKey] = useState(newId);
  const [site, setSite] = useState<Awaited<ReturnType<typeof readBudgetAction>> | "error" | null>(null);
  const [direction, setDirection] = useState(start);
  const [why, setWhy] = useState<"sale" | "gift" | "correction">("sale");
  const [text, setText] = useState("");
  /** Null as long as the usual price is kept. */
  const [paid, setPaid] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const { pending, error, run } = useAdminAction({ inWindow: true });

  useEffect(() => {
    let closed = false;
    readBudgetAction().then(
      (state) => !closed && setSite(state),
      () => !closed && setSite("error"),
    );
    return () => {
      closed = true;
    };
  }, []);

  const add = direction === "credit";
  const sale = add && why === "sale";
  const amount = parseInteger(text);
  const known = Number.isSafeInteger(amount) && amount > 0;
  const after = target.balanceMinor + (add ? amount : -amount);

  const { budget, currency, buyMinorPerPoint } =
    site && site !== "error" ? site : { budget: null, currency: null, buyMinorPerPoint: null };
  const price = amount * (buyMinorPerPoint ?? 0);
  const money = paid ?? (currency && isAmountMinor(price) ? minorToMajorString(price, currency) : "");
  const moneyMinor = currency ? parseMoney(money, currency) : 0;

  const problem =
    text.trim() && !known
      ? "Écris un nombre entier, plus grand que 0."
      : add && site === "error"
        ? "Le budget ne se lit pas. Ferme cette fenêtre et recommence."
        : known && add && budget !== null && amount > budget
          ? `Le budget n’a que ${points(budget)}. Recharge-le d’abord.`
          : known && after < 0
            ? `Impossible : ${target.name} n’a que ${points(target.balanceMinor)}.`
            : sale && money.trim() && moneyMinor === 0
              ? "L’argent reçu : écris un montant plus grand que 0."
              : null;
  const ready = known && problem === null && (sale ? moneyMinor > 0 : reason.trim().length >= 3) && (!add || budget !== null);

  return (
    <Modal title={`Points ${ofName(target.name)}`} subtitle={<strong className="font-semibold">Solde actuel : {points(target.balanceMinor)}</strong>} onClose={onClose}>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          const common = { targetUserId: target.userId, amount, direction, reason: reason.trim(), idempotencyKey };
          void run(
            () => adjustPointsAction(sale ? { ...common, kind: why, moneyMinor, currency } : { ...common, kind: add ? why : "correction" }),
            onClose,
          );
        }}
      >
        {!target.isBot && (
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
        )}
        {add && (
          <Choices
            label="C’est quoi ?"
            className="mt-4"
            value={why}
            onChange={setWhy}
            options={[
              { value: "sale", label: "Vente" },
              { value: "gift", label: "Cadeau" },
              { value: "correction", label: "Correction" },
            ]}
          />
        )}
        <div className={cn("mt-4 grid items-end gap-3", sale && "grid-cols-2")}>
          <div className="min-w-0">
            <label htmlFor="points-amount" className={LABEL}>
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
          </div>
          {sale && (
            <div className="min-w-0">
              <label htmlFor="points-money" className={LABEL}>
                Reçu{currency && `, en ${currency}`}
              </label>
              <input
                id="points-money"
                inputMode={currency && currencyExponent(currency) ? "decimal" : "numeric"}
                autoComplete="off"
                value={money}
                onChange={(event) => setPaid(event.target.value)}
                aria-describedby="points-after"
                required
                className={cn(FIELD, "mt-2 h-[50px]")}
              />
            </div>
          )}
        </div>
        <label htmlFor="points-reason" className={cn(LABEL, "mt-4")}>
          {sale ? "Référence du paiement (si tu en as une)" : "Pourquoi ?"}
        </label>
        <input
          id="points-reason"
          autoComplete="off"
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          placeholder={sale ? "Numéro ou nom" : add && why === "gift" ? "Prix du tournoi de Dames" : "Erreur corrigée, laquelle : …"}
          maxLength={240}
          required={!sale}
          className={cn(FIELD, "mt-2 h-[50px]")}
        />
        {!target.isBot && (
          <p className={cn(HINT, "mt-1.5")}>{target.name} verra ce mouvement dans son historique{!sale && ", et lira ce texte dans son mail"}.</p>
        )}
        <div
          id="points-after"
          aria-live="polite"
          className={cn(
            "mt-2.5 rounded-xl px-4 py-2.5 text-[15px] leading-6 font-semibold",
            problem ? "bg-[#fde8e5] text-[#a92318]" : "bg-[#e2f5ea] text-[#0a7540]",
          )}
        >
          {problem ?? (
            <>
              <p className="flex justify-between gap-3">
                Solde {ofName(target.name)} <strong className="whitespace-nowrap">{points(after)}</strong>
              </p>
              <p className="flex justify-between gap-3">
                Budget du site <strong className="whitespace-nowrap">{budget === null ? "…" : points(budget - (add ? amount : -amount))}</strong>
              </p>
            </>
          )}
        </div>
        <ModalActions onClose={onClose} pending={pending} error={error} disabled={!ready}>
          {add ? (sale ? "Vendre" : "Donner") : "Retirer"} {known && count(amount)}
        </ModalActions>
      </form>
    </Modal>
  );
}
