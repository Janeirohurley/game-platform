/**
 * The fictional tokens of the signed-in player.
 * GET reads the balance, POST offers more: they are free and never withdrawn.
 */
import { refundForgottenStakes } from "@/lib/wallet/match-stakes";
import {
  rateLimitResponse,
  walletErrorResponse,
  walletJson,
} from "@/lib/wallet/http";
import { stakeLimiter } from "@/lib/wallet/rate-limit";
import { requireWalletSession } from "@/lib/wallet/session";
import { getTokenBalance, giveTokens } from "@/lib/wallet/tokens";

export async function GET(request: Request) {
  try {
    const { user } = await requireWalletSession(request.headers);
    await refundForgottenStakes(user.id);
    return walletJson({ balance: await getTokenBalance(user.id) });
  } catch (error) {
    return walletErrorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const { user } = await requireWalletSession(request.headers);
    const decision = stakeLimiter.consume(`tokens:${user.id}`);
    if (!decision.allowed) return rateLimitResponse(decision);
    return walletJson({ balance: await giveTokens(user.id) });
  } catch (error) {
    return walletErrorResponse(error);
  }
}
