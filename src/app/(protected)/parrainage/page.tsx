import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";

import ArcadeShell from "@/components/arcade-shell";
import { InvitePage } from "@/components/referral/invite-page";
import { auth } from "@/lib/auth";
import { getInviterView, referralFor } from "@/lib/referral/referrals";

export const metadata: Metadata = { title: "Invite tes amis" };

export default async function ReferralPage() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/sign-in?redirect=/parrainage");
  const settings = await referralFor(session.user);
  if (!settings) notFound();
  return (
    <ArcadeShell>
      <InvitePage view={await getInviterView(session.user.id, settings)} />
    </ArcadeShell>
  );
}
