"use client";

import { useRouter } from "next/navigation";

import { CardButton, FrameCard } from "@/components/game-frame/frame-card";

/** Watching is free; a seat needs an account. Comes back to this page. */
export function SignInCard({ onClose }: { onClose: () => void }) {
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
              router.push(
                `/sign-in?redirect=${encodeURIComponent(pathname + search)}`,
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
