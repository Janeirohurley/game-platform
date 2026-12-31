/**
 * /api/wallet/deposits — purchases paid outside the site.
 *
 * POST: « J'ai payé ». Nothing moves until an administrator saw the money.
 * GET : the caller's own purchases.
 */
import { notify } from "@/lib/mails/notify";
import { refuseClosed } from "@/lib/site-rules";
import { createDeposit, listDepositsForUser } from "@/lib/wallet/deposit-requests";
import { parseJsonBody, rateLimitResponse, walletErrorResponse, walletJson } from "@/lib/wallet/http";
import { depositLimiter } from "@/lib/wallet/rate-limit";
import { requireWalletSession } from "@/lib/wallet/session";
import { depositRequestSchema } from "@/lib/validation/wallet";

export async function GET(request: Request) {
  try {
    const session = await requireWalletSession(request.headers);
    return walletJson({ deposits: await listDepositsForUser(session.user.id) });
  } catch (error) {
    return walletErrorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const session = await requireWalletSession(request.headers);
    const decision = depositLimiter.consume(`deposit:${session.user.id}`);
    if (!decision.allowed) return rateLimitResponse(decision);

    const body = await parseJsonBody(request, depositRequestSchema);
    // Here and not in the service: an agent buys at the office through it.
    await refuseClosed("deposit:system");
    const result = await createDeposit({ userId: session.user.id, ...body });
    if (!result.duplicate) notify("wallet.deposit.ask", session.user.id, body);
    return walletJson(result, result.duplicate ? 200 : 201);
  } catch (error) {
    return walletErrorResponse(error);
  }
}
