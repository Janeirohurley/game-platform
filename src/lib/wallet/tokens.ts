/**
 * The tokens people stake: fictional, free, and stuck inside the games.
 *
 * They live in their own wallet (JET). Withdrawals and admin credits only
 * ever touch the points wallet (PTS), so a token can never become money.
 */
import { postInternalMovement } from "./engine";
import { getBalanceMinor } from "./ledger";
import { WalletError } from "./errors";
import { ensureWallet } from "./wallet";

export const TOKEN_CURRENCY = "JET";
/** Offered at first, then again each time someone asks. */
export const TOKEN_GIFT = 1_000;
/** Enough for the highest stake; past it, tokens are only won. */
const GIFTS_UP_TO = 100_000;

async function give(walletId: string, idempotencyKey: string) {
  await postInternalMovement({
    type: "adjustment",
    walletId,
    currency: TOKEN_CURRENCY,
    posting: {
      legs: [
        { account: "wallet", walletId, amountMinor: TOKEN_GIFT },
        { account: "external:tokens", walletId: null, amountMinor: -TOKEN_GIFT },
      ],
    },
    idempotencyKey,
    metadata: { reason: "gift" },
  });
}

/** The token wallet of a user, with its welcome gift. */
export async function ensureTokenWallet(userId: string): Promise<string> {
  const { id } = await ensureWallet(userId, TOKEN_CURRENCY);
  await give(id, `tokens:welcome:${userId}`);
  return id;
}

export async function getTokenBalance(userId: string): Promise<number> {
  return getBalanceMinor(await ensureTokenWallet(userId));
}

export async function giveTokens(userId: string): Promise<number> {
  const walletId = await ensureTokenWallet(userId);
  if ((await getBalanceMinor(walletId)) >= GIFTS_UP_TO) {
    throw new WalletError("invalid_state", "Too many tokens already.");
  }
  await give(walletId, `tokens:gift:${crypto.randomUUID()}`);
  return getBalanceMinor(walletId);
}
