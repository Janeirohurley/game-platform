import { randomUUID } from "node:crypto";

import { cashEntries } from "@/lib/db/schema/cash";
import type { DbTx } from "./engine";

/** One line of money, in the transaction of what it belongs to. A repeated key writes nothing. */
export async function recordCash(
  tx: Pick<DbTx, "insert">,
  entry: Omit<typeof cashEntries.$inferInsert, "id" | "createdAt">,
): Promise<boolean> {
  const written = await tx
    .insert(cashEntries)
    .values({ id: randomUUID(), ...entry })
    .onConflictDoNothing({ target: cashEntries.idempotencyKey })
    .returning({ id: cashEntries.id });
  return written.length > 0;
}
