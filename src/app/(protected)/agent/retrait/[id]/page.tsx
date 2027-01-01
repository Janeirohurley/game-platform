import type { Metadata } from "next";

import { AgentCard, AgentFrame } from "@/components/agents/agent-frame";
import { TicketForm } from "@/components/agents/agent-forms";
import { Warning } from "@/components/agents/agent-shared";
import { readTicket } from "@/lib/agents/operations";
import { requireAgent, termsOf } from "@/lib/agents/page";

export const metadata: Metadata = { title: "Retrait — Espace agent" };

/** What the picture of a withdrawal opens on the phone of the agent. */
export default async function TicketPage({ params }: { params: Promise<{ id: string }> }) {
  const { open, stopped } = await requireAgent();
  const { id } = await params;
  const ticket = await readTicket(id);
  return (
    <AgentFrame title="Retrait" back>
      <AgentCard>
        {stopped || !open ? (
          <Warning>{stopped}</Warning>
        ) : ticket ? (
          <TicketForm id={id} player={{ name: ticket.name, image: ticket.image }} amount={ticket.operation.points} terms={termsOf(open)} />
        ) : (
          <Warning>Cette demande n’est plus valable. Demande au joueur d’en faire une autre.</Warning>
        )}
      </AgentCard>
    </AgentFrame>
  );
}
