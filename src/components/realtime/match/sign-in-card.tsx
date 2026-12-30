"use client";

import { useRouter } from "next/navigation";

import { CardButton, FrameCard } from "@/components/game-frame/frame-card";

/**
 * Watching is free; a seat needs an account. Comes back to this page, and to
 * the chosen table when there is one.
 */
export function SignInCard({
  tableId,
  onClose,
}: {
  tableId?: string;
  onClose: () => void;
}) {
  const router = useRouter();

  return (
    <FrameCard
      title="Connecte-toi pour jouer"
      onClose={onClose}
      actions={
        <>
          <CardButton
            main
            onClick={() => {
              const { pathname, search } = window.location;
              const query = new URLSearchParams(search);
              if (tableId) query.set("table", tableId);
              const back = pathname + (query.size > 0 ? `?${query}` : "");
              router.push(
                `/sign-in?redirect=${encodeURIComponent(back)}`,
              );
            }}
          >
            Me connecter
          </CardButton>
          <CardButton onClick={onClose}>Plus tard</CardButton>
        </>
      }
    >
      Les autres joueurs verront ton nom. Pour regarder, pas besoin de compte.
    </FrameCard>
  );
}
