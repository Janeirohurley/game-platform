"use client";

import { useState } from "react";

import { decideAgentAction, giveCashAction } from "@/lib/admin/agent-actions";
import { cn } from "cn";
import { Modal, ModalActions, useAdminAction } from "./modal";
import { BUTTON_MAUVE, BUTTON_PINK, BUTTON_YELLOW, FIELD, LABEL, SMALL, TALL } from "./ui";
import { RefuseWindow } from "./withdrawal-row-actions";

export function AgentRequestActions({ id, name }: { id: string; name: string }) {
  const [refusing, setRefusing] = useState(false);
  const { pending, run } = useAdminAction();
  return (
    <div className="grid grid-cols-2 gap-2 lg:flex lg:justify-end">
      <button type="button" disabled={pending} onClick={() => setRefusing(true)} className={cn(BUTTON_PINK, SMALL)}>
        Refuser
      </button>
      <button type="button" disabled={pending} onClick={() => run(() => decideAgentAction(id, "accept"))} className={cn(BUTTON_YELLOW, SMALL)}>
        Accepter
      </button>
      {refusing && (
        <RefuseWindow
          title={`Refuser la demande de ${name} ?`}
          subtitle="Cette personne pourra envoyer une autre demande."
          placeholder="Il y a déjà un agent dans ce quartier…"
          name={name}
          refuse={(reason) => decideAgentAction(id, "refuse", reason)}
          onClose={() => setRefusing(false)}
        >
          Refuser
        </RefuseWindow>
      )}
    </div>
  );
}

export function AgentSwitch({ id, name, active }: { id: string; name: string; active: boolean }) {
  const [asking, setAsking] = useState(false);
  const page = useAdminAction();
  const { pending, error, run } = useAdminAction({ inWindow: true });
  if (!active) {
    return (
      <button type="button" disabled={page.pending} onClick={() => page.run(() => decideAgentAction(id, "resume"))} className={cn(BUTTON_MAUVE, TALL)}>
        Remettre en service
      </button>
    );
  }
  return (
    <>
      <button type="button" onClick={() => setAsking(true)} className={cn(BUTTON_PINK, TALL)}>
        Suspendre cet agent
      </button>
      {asking && (
        <Modal title={`Suspendre ${name} ?`} subtitle="Plus aucun dépôt ni retrait avec cet agent. Ses points et ses commissions restent, et tu peux le remettre en service." onClose={() => setAsking(false)}>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              void run(() => decideAgentAction(id, "suspend"), () => setAsking(false));
            }}
          >
            <ModalActions danger onClose={() => setAsking(false)} pending={pending} error={error}>
              Suspendre
            </ModalActions>
          </form>
        </Modal>
      )}
    </>
  );
}

/** The agent says the number once the money is in their hands. */
export function GiveCash({ agentId, id }: { agentId: string; id: string }) {
  const [secret, setSecret] = useState("");
  const { pending, run } = useAdminAction();
  return (
    <form
      className="mt-3"
      onSubmit={(event) => {
        event.preventDefault();
        void run(() => giveCashAction({ agentId, id, secret }));
      }}
    >
      <label htmlFor="cash-secret" className={LABEL}>
        Code de l’agent
      </label>
      <div className="mt-2 flex gap-2.5">
        <input id="cash-secret" inputMode="numeric" autoComplete="off" maxLength={7} value={secret} onChange={(event) => setSecret(event.target.value)} className={cn(FIELD, "h-12 min-w-0 flex-1")} />
        <button type="submit" disabled={secret.replace(/\s/g, "").length !== 6 || pending} className={cn(BUTTON_YELLOW, "h-11 px-4 text-[15px]")}>
          Argent donné
        </button>
      </div>
    </form>
  );
}
