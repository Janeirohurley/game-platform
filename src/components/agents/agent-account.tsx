"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

import { ProfileSecurity } from "@/components/profile/profile-security";
import { useHydrated } from "@/hooks/use-hydrated";
import { authClient } from "@/lib/auth-client";
import { AVATARS, DEFAULT_AVATAR } from "@/lib/profile/images";
import { Problem } from "./agent-shared";

/** The face a player sees next to the code. */
export function AgentPicture({ image }: { image: string | null }) {
  const router = useRouter();
  const [chosen, setChosen] = useState(image || DEFAULT_AVATAR);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  async function choose(src: string) {
    const before = chosen;
    setChosen(src);
    setBusy(true);
    setProblem(null);
    const { error } = await authClient.updateUser({ image: src }).catch(() => ({ error: true }));
    setBusy(false);
    if (!error) return router.refresh();
    setChosen(before);
    setProblem("Ça n’a pas marché. Réessaie.");
  }

  return (
    <>
      <div role="group" aria-label="Ton image" className="mt-3.5 grid grid-cols-5 gap-3 px-0.5 lg:gap-5">
        {AVATARS.map(({ src, label }) => (
          <button
            key={src}
            type="button"
            aria-label={label}
            aria-pressed={chosen === src}
            disabled={busy}
            onClick={() => void choose(src)}
            className="aspect-square cursor-pointer rounded-full outline-[#5b3fd0] focus-visible:outline-3 focus-visible:outline-offset-[7px] aria-pressed:ring-[5px] aria-pressed:ring-[#ffd54a]"
          >
            {/* eslint-disable-next-line @next/next/no-img-element -- drawing */}
            <img src={src} alt="" className="size-full" />
          </button>
        ))}
      </div>
      <Problem>{problem}</Problem>
    </>
  );
}

export function AgentSecurity({ gamerTag }: { gamerTag: string }) {
  const { data } = authClient.useSession();
  const session = useHydrated() ? data : null;
  return <ProfileSecurity currentToken={session?.session.token} gamerTag={gamerTag} />;
}
