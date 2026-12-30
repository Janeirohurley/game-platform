/**
 * Canonical wallet vocabulary — a PURE module (no drizzle, no server
 * imports) so the schema, the engine, the API layer and the browser
 * components all agree on the exact same strings.
 *
 * The database CHECK constraints in `schema/wallet.ts` are built from
 * these arrays, so adding a status here (plus a transition in
 * `state.ts`) is the only place to touch.
 */

/** What kind of movement a wallet transaction is. */
export const WALLET_TRANSACTION_TYPES = [
  "deposit",
  "withdrawal",
  "payment",
  "refund",
  "reversal",
  /**
   * Internal game-stake movements (mises). No payment provider and no
   * external rail — they only move money between a wallet and the
   * per-match escrow, through `postInternalMovement`. See
   * docs/wallet-mises-jeux.md.
   */
  "stake",
  "payout",
  /**
   * Manual administrator movement (credit or debit) with a mandatory
   * reason. No provider, no external rail — see the admin console.
   */
  "adjustment",
  /** The only movement that makes points, or takes them away for good. */
  "recharge",
  /** The points of a paid withdrawal come back to the account of the site. */
  "withdrawal_paid",
  /** Written once by the migration that opened the budget. */
  "opening",
] as const;

/** Movements between accounts of the site: no wallet of a player in them. */
export const SITE_TRANSACTION_TYPES = [
  "recharge",
  "withdrawal_paid",
  "opening",
] as const satisfies readonly (typeof WALLET_TRANSACTION_TYPES)[number][];

export type WalletTransactionType = (typeof WALLET_TRANSACTION_TYPES)[number];

/**
 * Explicit lifecycle:
 *
 *   created ─► pending ─► processing ─► succeeded ─► refunded / reversed
 *       └──────────┴──────────┴──► failed / cancelled / expired
 *
 * Only `succeeded` moves money that was waiting on an external party;
 * deposits credit the wallet exclusively at that point (see engine.ts).
 */
export const WALLET_TRANSACTION_STATUSES = [
  "created",
  "pending",
  "processing",
  "succeeded",
  "failed",
  "cancelled",
  "expired",
  "refunded",
  "reversed",
] as const;

export type WalletTransactionStatus =
  (typeof WALLET_TRANSACTION_STATUSES)[number];

export function isWalletTransactionType(
  value: string,
): value is WalletTransactionType {
  return (WALLET_TRANSACTION_TYPES as readonly string[]).includes(value);
}

export function isWalletTransactionStatus(
  value: string,
): value is WalletTransactionStatus {
  return (WALLET_TRANSACTION_STATUSES as readonly string[]).includes(value);
}

/** Statuses a user may cancel (a cancellation simply reverses the movement). */
export const CANCELLABLE_STATUSES: readonly WalletTransactionStatus[] = [
  "created",
  "pending",
  "processing",
];

/** Statuses that still await an external outcome (pending-state sweeps). */
export const NON_TERMINAL_STATUSES: readonly WalletTransactionStatus[] = [
  "created",
  "pending",
  "processing",
];
