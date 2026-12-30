import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound } from "next/navigation";

import ArcadeShell from "@/components/arcade-shell";
import { InviteLanding } from "@/components/referral/invite-landing";
import { auth } from "@/lib/auth";
import { findInviter } from "@/lib/referral/referrals";
import { getReferralSettings } from "@/lib/referral/settings";

export const metadata: Metadata = { title: "Une invitation à jouer", robots: { index: false } };

/** The code itself is kept by the proxy, in a signed cookie. */
export default async function InvitationPage({ params }: { params: Promise<{ code: string }> }) {
  const inviter = await findInviter((await params).code);
  if (!inviter) notFound();
  const session = await auth.api.getSession({ headers: await headers() });
  const { open, friendAmount } = await getReferralSettings();
  return (
    <ArcadeShell>
      <InviteLanding
        inviter={inviter.name}
        // Closed: no gift is promised.
        amount={open ? friendAmount : 0}
        signedIn={Boolean(session)}
      />
    </ArcadeShell>
  );
}
