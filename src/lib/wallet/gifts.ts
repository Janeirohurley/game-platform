/**
 * The gifts of the referral are for playing: they never become money. Without
 * this, false friends would be a way to make some.
 *
 * Read from the ledger, nothing more is stored. A player spends their own
 * points first, and a gift which was lost is gone: what is locked never goes
 * above the lowest balance seen since. A paid match counts as one movement,
 * its result, so that paying an entry and getting it back unlocks nothing;
 * the same for a withdrawal which was refused.
 */
import { sql } from "drizzle-orm";

import { db } from "@/lib/db";
import type { DbTx } from "./engine";
import { WalletError } from "./errors";
import { toAmount } from "./ledger";

/** The points of this wallet which can only be played. `except`: as it was before this movement. */
export async function getGiftMinor(walletId: string, executor: Pick<typeof db, "execute"> = db, except = ""): Promise<number> {
  const [row] = await executor.execute<{ gift: string }>(sql`
    with moves as (
      select
        coalesce(t.metadata->>'roomId', t.metadata->>'withdrawalRequestId', t.id) as id,
        max(e.created_at) as at,
        sum(e.amount_minor) as net,
        coalesce(sum(e.amount_minor) filter (where t.metadata->>'referralId' is not null), 0) as gift
      from ledger_entries e
      join wallet_transactions t on t.id = e.transaction_id
      where e.wallet_id = ${walletId} and t.id <> ${except}
      group by 1
    ), steps as (
      select
        sum(net) over so_far as balance,
        sum(gift) over so_far as gifts,
        sum(gift) over () as total
      from moves
      window so_far as (order by at, id rows unbounded preceding)
    )
    select greatest(0, least(max(total), min(balance + total - gifts)))::text as gift from steps`);
  return toAmount(row.gift);
}

/** After a movement towards money, with the wallet locked: the gift must still be there, or all is undone. */
export async function assertGiftKept(tx: DbTx, walletId: string, transactionId: string): Promise<void> {
  const gift = await getGiftMinor(walletId, tx, transactionId);
  if (gift === 0) return;
  const [row] = await tx.execute<{ balance: string }>(
    sql`select coalesce(sum(amount_minor), 0)::text as balance from ledger_entries where wallet_id = ${walletId}`,
  );
  if (toAmount(row.balance) < gift) throw new WalletError("insufficient_funds", "Referral gifts cannot be withdrawn.", { gift });
}
