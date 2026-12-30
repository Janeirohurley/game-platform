"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";

import { ARCADE_FONTS } from "@/components/arcade-fonts";
import { CardButton, FrameCard } from "@/components/game-frame/frame-card";
import { ACCOUNT_NOTICE } from "@/lib/account/notice";

/** Says once, on any page, that the account waits to be deleted, or that it is kept. */
export function AccountNotice() {
  const path = usePathname();
  const [notice, setNotice] = useState<string | null>(null);

  // On each page: signing in with a password changes the page without a reload.
  useEffect(() => {
    const cookie = document.cookie.split("; ").find((entry) => entry.startsWith(`${ACCOUNT_NOTICE}=`));
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the cookie is only known in the browser
    if (cookie) setNotice(decodeURIComponent(cookie.slice(ACCOUNT_NOTICE.length + 1)));
  }, [path]);

  const until = new Date(notice ?? "");
  const kept = notice === "kept";
  if (!kept && Number.isNaN(until.getTime())) return null;

  function close() {
    document.cookie = `${ACCOUNT_NOTICE}=; path=/; max-age=0`;
    setNotice(null);
  }

  return (
    <div lang="fr">
      <FrameCard
        className={ARCADE_FONTS}
        title={kept ? "Ton compte est gardé" : "Ton compte attend"}
        onClose={close}
        actions={
          <CardButton main onClick={close}>
            {kept ? "Continuer" : "J’ai compris"}
          </CardButton>
        }
      >
        {kept ? (
          <p>Tu es revenu à temps&nbsp;: la suppression est annulée. Tes points et ton profil n’ont pas changé.</p>
        ) : (
          <p>
            Il sera supprimé le{" "}
            <strong className="text-[#14102b]">
              {until.toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" })}
            </strong>
            . Tes points t’attendent jusque-là. Pour tout garder, reconnecte-toi avant cette date.
          </p>
        )}
      </FrameCard>
    </div>
  );
}
