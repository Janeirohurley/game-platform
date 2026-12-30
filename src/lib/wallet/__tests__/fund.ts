import { randomUUID } from "node:crypto";

import { db } from "@/lib/db";
import { walletTransactions } from "@/lib/db/schema/wallet";
import { postLedger } from "../ledger";

/**
 * Test-only: points put in a wallet, or taken out, without the budget of the
 * site. The engine refuses this on purpose, so the lines are written directly.
 */
export async function fund(walletId: string, amountMinor: number, currency = "PTS"): Promise<void> {
  const id = randomUUID();
  const gross = Math.abs(amountMinor);
  await db.insert(walletTransactions).values({
    id, walletId, type: "deposit", status: "succeeded", currency,
    grossAmount: gross, netAmount: gross, idempotencyKey: `test-faucet-${id}`, completedAt: new Date(),
  });
  await postLedger(db, {
    transactionId: id,
    currency,
    posting: {
      legs: [
        { account: "wallet", walletId, amountMinor },
        { account: "external:test-faucet", walletId: null, amountMinor: -amountMinor },
      ],
    },
  });
}
