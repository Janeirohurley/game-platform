import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";

import ArcadeShell from "@/components/arcade-shell";
import { FriendPage } from "@/components/referral/friend-page";
import { auth } from "@/lib/auth";
import { getFriendView, referralFor } from "@/lib/referral/referrals";

export const metadata: Metadata = { title: "Ton cadeau" };

export default async function GiftPage() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/sign-in?redirect=/parrainage/cadeau");
  const settings = await referralFor(session.user);
  const view = settings && (await getFriendView(session.user.id, settings));
  if (!view) notFound();
  return (
    <ArcadeShell>
      <FriendPage view={view} />
    </ArcadeShell>
  );
}
