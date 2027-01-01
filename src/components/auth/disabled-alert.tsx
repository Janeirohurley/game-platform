"use client";

import { CardButton, FrameCard } from "@/components/game-frame/frame-card";
import { Frost, FrozenCoins } from "@/components/wallet/frozen-coins";
import { TouchLock, useFreezeSound, Why, WriteToUs } from "@/components/wallet/frozen-points";
import { disabledUntil } from "@/lib/auth/errors";

/** A disabled account at the door: the pawns are frozen, and it says until when. */
export function DisabledAlert({
  until,
  reason = null,
  check,
  onFree,
  onClose,
}: {
  until?: string | null;
  reason?: string | null;
  /** Tries to come in again. None: the link of a mail works only once. */
  check?: () => Promise<boolean>;
  onFree?: () => void;
  onClose: () => void;
}) {
  useFreezeSound();
  const end = disabledUntil(until);
  return (
    <FrameCard
      className="max-w-[460px]"
      title="Ton compte est désactivé"
      image={
        <>
          <Frost />
          <FrozenCoins
            what="pawns"
            check={check ?? (async () => Promise.reject(new Error("Reconnecte-toi pour vérifier")))}
            onFree={onFree ?? onClose}
            className="mt-6 mb-6 w-[min(300px,70vw)] lg:w-[360px]"
          />
        </>
      }
      onClose={onClose}
      actions={
        <CardButton tone="mauve" onClick={onClose}>
          Fermer
        </CardButton>
      }
    >
      {check && <TouchLock className="mb-2 text-[#5b3fd0]" />}
      <p>{end ? <>Tu pourras revenir le <strong className="text-[#14102b]">{end}</strong>.</> : "Tu ne peux pas te connecter."}</p>
      <Why reason={reason} />
      <WriteToUs />
    </FrameCard>
  );
}
