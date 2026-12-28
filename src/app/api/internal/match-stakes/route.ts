/**
 * POST /api/internal/match-stakes — the stakes of a match.
 *
 * Server-to-server, authenticated by a per-request HMAC of the raw body (see
 * `verifyRealtimeSignature`). The game room takes the stakes when the match
 * starts and gives them back when it cannot go to its end. The payout comes
 * with the result: `/api/profile/match-results`.
 */

import { NextResponse } from "next/server";

import { cancelHold, fundMatch, voidStakes } from "@/lib/wallet/match-stakes";
import { walletErrorResponse } from "@/lib/wallet/http";
import { verifyRealtimeSignature } from "@/lib/realtime/request-signature";
import { matchStakeActionSchema } from "@/lib/validation/wallet";

export async function POST(request: Request) {
  const rawBody = await request.text();

  if (
    !verifyRealtimeSignature(
      rawBody,
      request.headers.get("x-realtime-signature"),
    )
  ) {
    return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
  }

  let json: unknown;
  try {
    json = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = matchStakeActionSchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid payload", details: parsed.error.flatten() },
      { status: 400 },
    );
  }

  const { data } = parsed;
  try {
    if (data.action === "fund") {
      await fundMatch({ ...data, stakeMinor: data.stake });
    } else if (data.userId) {
      await cancelHold({
        userId: data.userId,
        roomId: data.roomId,
        idempotencyKey: "",
        whilePlaying: true,
      });
    } else {
      await voidStakes(data.roomId);
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("[match-stakes]", data.action, "failed:", error);
    return walletErrorResponse(error);
  }
}
