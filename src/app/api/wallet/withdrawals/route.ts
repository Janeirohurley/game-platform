/**
 * /api/wallet/withdrawals — MANUAL payout requests.
 *
 * POST: the points are debited immediately (same transaction as the
 *       request row), so an overdraft race is impossible and the balance
 *       the user sees is always the spendable one.
 * GET : the caller's own request history.
 *
 * No provider, no rail: an administrator pays outside the app and then
 * marks the request as paid.
 */

import { CodeError } from "@/lib/account/code-guard";
import { checkSecretCode } from "@/lib/account/secret-code";
import { secretSchema } from "@/lib/agents/validation";
import { notify } from "@/lib/mails/notify";
import { refuseClosed } from "@/lib/site-rules";
import { WalletError } from "@/lib/wallet/errors";
import {
  createWithdrawalRequest,
  listWithdrawalRequestsForUser,
} from "@/lib/wallet/withdrawal-requests";
import {
  parseJsonBody,
  rateLimitResponse,
  walletErrorResponse,
  walletJson,
} from "@/lib/wallet/http";
import { withdrawalLimiter } from "@/lib/wallet/rate-limit";
import { requireWalletSession } from "@/lib/wallet/session";
import { withdrawalRequestSchema } from "@/lib/validation/wallet";

export async function GET(request: Request) {
  try {
    const session = await requireWalletSession(request.headers);
    const rows = await listWithdrawalRequestsForUser(session.user.id);
    return walletJson({ requests: rows });
  } catch (error) {
    return walletErrorResponse(error);
  }
}

/** The code secret is asked here: an order sent without the screen needs it too. */
export async function POST(request: Request) {
  try {
    const session = await requireWalletSession(request.headers);

    const decision = withdrawalLimiter.consume(`withdrawal:${session.user.id}`);
    if (!decision.allowed) return rateLimitResponse(decision);

    const body = await parseJsonBody(request, withdrawalRequestSchema.extend({ code: secretSchema }));
    await refuseClosed("withdrawal:system");
    await checkSecretCode(session.user.id, body.code);
    const result = await createWithdrawalRequest({
      userId: session.user.id,
      points: body.points,
      userNote: body.note ?? null,
      idempotencyKey: body.idempotencyKey,
    });
    if (!result.duplicate) notify("wallet.withdrawal.ask", session.user.id, { points: body.points });

    return walletJson(
      {
        request: result.request,
        balanceMinor: result.balanceMinor,
        duplicate: result.duplicate,
      },
      result.duplicate ? 200 : 201,
    );
  } catch (error) {
    if (error instanceof CodeError) return walletErrorResponse(new WalletError("forbidden", "Wrong secret code.", { secretCode: error.message }));
    return walletErrorResponse(error);
  }
}
