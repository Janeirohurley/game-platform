"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";

import {
  approveWithdrawalAction,
  markWithdrawalPaidAction,
  rejectWithdrawalAction,
} from "@/lib/admin/points-actions";
import { cn } from "cn";
import { Modal, ModalActions, useAdminAction, type ActionResult } from "./modal";
import { BUTTON_PINK, BUTTON_YELLOW, FIELD, HINT, LABEL, LINK, ofName, points, SMALL } from "./ui";
import { ConfirmWindow } from "./user-row-actions";

/**
 * The answer to one request. The server checks the admin role and the state of
 * the request again inside every action.
 */
export function WithdrawalRowActions({
  requestId,
  approved,
  name,
  amount,
  account,
  frozen,
}: {
  requestId: string;
  approved: boolean;
  name: string;
  amount: number;
  account: string;
  /** Their points are frozen: never paid without reading it. */
  frozen: boolean;
}) {
  const [refusing, setRefusing] = useState(false);
  const [warned, setWarned] = useState(false);
  const { pending, run } = useAdminAction();

  return (
    <div className="grid grid-cols-2 gap-2 lg:flex lg:justify-end">
      <button type="button" disabled={pending} onClick={() => setRefusing(true)} className={cn(BUTTON_PINK, SMALL)}>
        Refuser
      </button>
      <button
        type="button"
        disabled={pending}
        onClick={() =>
          frozen ? setWarned(true) : run(() => (approved ? markWithdrawalPaidAction : approveWithdrawalAction)(requestId))
        }
        className={cn(BUTTON_YELLOW, SMALL)}
      >
        {approved ? "C’est payé" : "Accepter"}
      </button>
      {warned && (
        <ConfirmWindow
          title={`Les points ${ofName(name)} sont bloqués`}
          text={
            <>
              Un administrateur vérifie ce compte. <Link href={`/admin/comptes/${account}`} className={LINK}>Lis son dossier</Link> avant de
              continuer.
            </>
          }
          button={approved ? "C’est payé quand même" : "Accepter quand même"}
          danger
          action={() => (approved ? markWithdrawalPaidAction(requestId, true) : approveWithdrawalAction(requestId))}
          onClose={() => setWarned(false)}
        />
      )}
      {refusing && (
        <RefuseWindow
          title={`Refuser le retrait de ${name} ?`}
          subtitle={`Ses ${points(amount)} reviendront sur son solde.`}
          placeholder="Le numéro est incomplet…"
          name={name}
          refuse={(reason) => rejectWithdrawalAction({ requestId, reason })}
          onClose={() => setRefusing(false)}
        >
          Refuser et rendre
        </RefuseWindow>
      )}
    </div>
  );
}

/** A refusal always says why: the player reads it. */
export function RefuseWindow({
  title,
  subtitle,
  placeholder,
  name,
  refuse,
  onClose,
  children,
}: {
  title: string;
  subtitle: string;
  placeholder: string;
  name: string;
  refuse: (reason: string) => Promise<ActionResult>;
  onClose: () => void;
  children: ReactNode;
}) {
  const [reason, setReason] = useState("");
  const { pending, error, run } = useAdminAction({ inWindow: true });

  return (
    <Modal title={title} subtitle={subtitle} onClose={onClose}>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void run(() => refuse(reason.trim()), onClose);
        }}
      >
        <label htmlFor="refuse-reason" className={cn(LABEL, "mt-5")}>
          Pourquoi ?
        </label>
        <textarea
          id="refuse-reason"
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          placeholder={placeholder}
          maxLength={240}
          rows={3}
          required
          className={cn(FIELD, "mt-2 min-h-[92px] py-3")}
        />
        <p className={cn(HINT, "mt-1.5")}>{name} lira ce texte.</p>
        <ModalActions danger onClose={onClose} disabled={reason.trim().length < 3} pending={pending} error={error}>
          {children}
        </ModalActions>
      </form>
    </Modal>
  );
}
