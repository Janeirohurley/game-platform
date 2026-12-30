"use client";

import { decideReferralAction } from "@/lib/admin/referral-actions";
import { cn } from "cn";
import { useAdminAction } from "./modal";
import { BLOCK, BUTTON_MAUVE, BUTTON_YELLOW, HINT, LINES, SMALL, TITLE } from "./ui";

export interface Decision {
  id: string;
  friend: string;
  inviter: string;
  when: string;
}

/** Friends who finished while the referral was closed or the budget too low: pay them or not, once. */
export function ReferralDecisions({ list, ready }: { list: Decision[]; ready: boolean }) {
  const { pending, run } = useAdminAction();
  return (
    <section className={cn(BLOCK, "mb-3 px-4 pt-3.5 pb-1.5 lg:mb-4 lg:px-6 lg:pt-[17px]")}>
      <h2 className={TITLE}>À décider</h2>
      <p className={cn(HINT, "mt-1")}>
        {ready
          ? "Ces amis ont fini leurs parties pendant que le parrainage était fermé, ou que le budget était trop petit. Payer prend dans le budget les cadeaux réglés plus bas."
          : "Ces amis ont fini leurs parties pendant que le parrainage était fermé, ou que le budget était trop petit. Pour les payer, choisis d’abord les cadeaux plus bas, puis enregistre."}
      </p>
      <ul className={cn(LINES, "mt-1.5")}>
        {list.map(({ id, friend, inviter, when }) => (
          <li key={id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2.5 py-3">
            <p className="min-w-0 text-[15.5px] wrap-anywhere">
              <strong>{friend}</strong>, invité par <strong>{inviter}</strong>
              <span className={cn(HINT, "block")}>{when}</span>
            </p>
            <div className="flex gap-2 max-sm:w-full max-sm:*:flex-1">
              <button
                type="button"
                disabled={!ready || pending}
                aria-label={`Payer les cadeaux de ${friend}`}
                onClick={() => void run(() => decideReferralAction(id, true))}
                className={cn(BUTTON_YELLOW, SMALL)}
              >
                Payer
              </button>
              <button
                type="button"
                disabled={pending}
                aria-label={`Ne pas payer les cadeaux de ${friend}`}
                onClick={() => void run(() => decideReferralAction(id, false))}
                className={cn(BUTTON_MAUVE, SMALL)}
              >
                Ne pas payer
              </button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
