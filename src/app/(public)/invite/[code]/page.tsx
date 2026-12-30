import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound } from "next/navigation";

import ArcadeShell from "@/components/arcade-shell";
import { InviteLanding } from "@/components/referral/invite-landing";
import { auth } from "@/lib/auth";
import { findInviter } from "@/lib/referral/referrals";
import { friendGift } from "@/lib/referral/settings";
import { preview } from "@/lib/previews/preview";

interface InvitationPageProps {
  params: Promise<{ code: string }>;
}

export async function generateMetadata({ params }: InvitationPageProps): Promise<Metadata> {
  const { code } = await params;
  const [inviter, gift] = await Promise.all([findInviter(code), friendGift()]);
  if (!inviter) return { title: "Une invitation à jouer", robots: { index: false } };
  const title = `${inviter.name} t’invite à jouer`;
  return {
    title,
    description: gift > 0
      ? "Crée ton compte et finis 3 parties : un cadeau t’attend."
      : "Crée ton compte et viens jouer avec tes amis.",
    robots: { index: false },
    ...preview(`/api/apercu/invitation/${encodeURIComponent(code)}`, title),
  };
}

/** The code itself is kept by the proxy, in a signed cookie. */
export default async function InvitationPage({ params }: InvitationPageProps) {
  const inviter = await findInviter((await params).code);
  if (!inviter) notFound();
  const session = await auth.api.getSession({ headers: await headers() });
  return (
    <ArcadeShell>
      <InviteLanding
        inviter={inviter.name}
        amount={await friendGift()}
        signedIn={Boolean(session)}
      />
    </ArcadeShell>
  );
}
