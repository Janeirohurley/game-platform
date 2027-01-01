/**
 * POST /api/internal/paid-matches — the entries of the paid matches.
 *
 * Server-to-server, signed like `/api/internal/bots`. The result comes
 * through `/api/profile/match-results`, where the gains are computed.
 */

import { after, NextResponse } from "next/server";

import { dropOldConnections } from "@/lib/account/connections";
import { emptyDueAccounts } from "@/lib/account/deletion";
import { finishExclusions } from "@/lib/account/exclusion";
import { verifyRealtimeSignature } from "@/lib/realtime/request-signature";
import { paidMatchActionSchema } from "@/lib/validation/wallet";
import { isWalletError } from "@/lib/wallet/errors";
import { parseInput, walletErrorResponse, walletJson } from "@/lib/wallet/http";
import {
  checkPaidMatches,
  enterPaidMatch,
  leavePaidMatch,
  openPaidMatch,
  startPaidMatch,
  voidPaidMatch,
} from "@/lib/wallet/paid-matches";
import { readClosedRules } from "@/lib/site-rules";
import { getPaidRules } from "@/lib/wallet/paid-rules";

export async function POST(request: Request) {
  const rawBody = await request.text();
  if (!verifyRealtimeSignature(rawBody, request.headers.get("x-realtime-signature"))) {
    return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
  }

  try {
    const data = parseInput(paidMatchActionSchema, JSON.parse(rawBody));
    switch (data.action) {
      case "open":
        return walletJson(
          await openPaidMatch({
            ...data,
            seat: { userId: data.userId, seatId: data.seatId },
          }),
        );
      case "enter":
        await enterPaidMatch({
          ...data,
          seat: { userId: data.userId, seatId: data.seatId },
        });
        return walletJson({ ok: true });
      case "leave":
        return walletJson(await leavePaidMatch(data));
      case "start":
        await startPaidMatch(data);
        return walletJson({ ok: true });
      case "void":
        return walletJson({ refunded: await voidPaidMatch(data.roomId, data.reason) });
      case "check":
        // The only clock of the site: the game server calls every minute.
        after(async () => {
          for (const task of [finishExclusions, emptyDueAccounts, dropOldConnections]) {
            await task().catch((error) => console.error("[account]", error));
          }
        });
        return walletJson({
          ...(await checkPaidMatches(data.rooms)),
          // The public list hides every price while they are closed.
          open: (await getPaidRules()) !== null,
          closed: (await readClosedRules()).filter((rule) => !/^(mail|pause):/.test(rule)),
        });
    }
  } catch (error) {
    if (!isWalletError(error)) console.error("[paid-matches] failed:", error);
    return walletErrorResponse(error);
  }
}
