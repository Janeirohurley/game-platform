import { headers } from "next/headers";
import { NextResponse } from "next/server";

import { isAgent } from "@/lib/agents/agents";
import { auth } from "@/lib/auth";
import { hasGift, referralFor } from "@/lib/referral/referrals";

/** What the menu and the sign-up form may show to this visitor. */
export async function GET() {
  const session = await auth.api.getSession({ headers: await headers() });
  const open = Boolean(await referralFor(session?.user ?? {}));
  const gift = open && session !== null && (await hasGift(session.user.id));
  const agent = session !== null && (await isAgent(session.user.id));
  return NextResponse.json({ open, gift, agent }, { headers: { "Cache-Control": "no-store" } });
}
