import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";

import { INVITE_COOKIE, verifyCode } from "@/lib/referral/invite-code";
import { findInviter } from "@/lib/referral/referrals";
import { getReferralSettings } from "@/lib/referral/settings";

/** Who owns the code that was typed, or else the one of the link that was opened. */
export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code") ?? verifyCode((await cookies()).get(INVITE_COOKIE)?.value);
  const { open } = await getReferralSettings();
  const inviter = open ? await findInviter(code) : null;
  return NextResponse.json(
    // The picture of a private profile stays private; the name is already on the page of the link.
    inviter && { code, name: inviter.name, image: inviter.isPublic === false ? null : inviter.image },
    { headers: { "Cache-Control": "no-store" } },
  );
}
