"use client";

import { CardButton, FrameCard } from "@/components/game-frame/frame-card";

/** Before asking for the seat of a player who left a running match. */
export function AskCard({
  onAsk,
  onClose,
}: {
  onAsk: () => void;
  onClose: () => void;
}) {
  return (
    <FrameCard
      title="Reprendre une place ?"
      onClose={onClose}
      actions={
        <>
          <CardButton main onClick={onAsk}>
            Demander la place
          </CardButton>
          <CardButton onClick={onClose}>Non merci</CardButton>
        </>
      }
    >
      <p>
        La partie est déjà commencée. Tu continues à la place d’un joueur
        parti, avec ses pions là où ils sont. Tu risques de perdre, et le
        résultat compte pour toi.
      </p>
    </FrameCard>
  );
}
