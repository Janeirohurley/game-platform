import { NextResponse } from "next/server";

import { drawPreview } from "@/lib/previews/draw";
import { drawable, SITE_IMAGE } from "@/lib/previews/preview";
import { findInviter } from "@/lib/referral/referrals";
import { friendGift } from "@/lib/referral/settings";

/** « Aline t’invite à jouer », under an invitation link. */
export async function GET(_: Request, { params }: { params: Promise<{ code: string }> }) {
  const [inviter, gift] = await Promise.all([findInviter((await params).code), friendGift()]);
  const name = drawable(inviter?.name ?? "");
  if (!inviter || !name) return new NextResponse(null, { status: 307, headers: { Location: SITE_IMAGE } });
  return drawPreview(
    "invitation",
    gift > 0 ? "invitation-cadeau" : "invitation",
    name,
    // The picture of a private profile stays private.
    inviter.isPublic === false ? null : inviter.image,
  );
}
