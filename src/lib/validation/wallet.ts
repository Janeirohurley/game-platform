/**
 * Wallet input validation — internal points only: the client sends
 * `{ amount/points, currency }`, never a provider-shaped payload.
 * Amounts are INTEGER MINOR UNITS, so no float ever crosses the wire.
 *
 * Absent from every schema BY DESIGN: status, fees, balances, ledger
 * fields — those are server-owned and structurally unreachable from a
 * client payload.
 */

import { z } from "zod";

import { isGameId } from "@/lib/games/registry";
import { MAX_AMOUNT_MINOR } from "@/lib/wallet/money";
import { MONEY_CODES, SUPPORTED_CURRENCY_CODES } from "@/lib/wallet/currencies";
import {
  WALLET_TRANSACTION_STATUSES,
  WALLET_TRANSACTION_TYPES,
} from "@/lib/wallet/constants";

/** Integer minor units — the only amount representation on the wire. */
export const amountSchema = z
  .number()
  .int("Amount must be an integer of minor units")
  .positive("Amount must be positive")
  .max(MAX_AMOUNT_MINOR, "Amount is too large");

export const currencySchema = z
  .string()
  .regex(/^[A-Za-z]{3}$/, "Currency must be a 3-letter ISO-4217 code")
  .transform((value) => value.toUpperCase())
  .refine(
    (value) => (SUPPORTED_CURRENCY_CODES as readonly string[]).includes(value),
    "Unsupported currency",
  );

/**
 * Client-supplied idempotency key — REQUIRED for money movement so a
 * retried request can never open a second transaction.
 */
export const idempotencyKeySchema = z
  .string()
  .min(8, "Idempotency key must be at least 8 characters")
  .max(128, "Idempotency key is too long")
  .regex(/^[A-Za-z0-9_.:-]+$/, "Invalid idempotency key");

/** Transaction list filters (user + admin read models). */
export const transactionFilterSchema = z.object({
  page: z.coerce.number().int().min(1).max(10_000).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(20),
  type: z
    .enum(WALLET_TRANSACTION_TYPES)
    .optional(),
  status: z
    .enum(WALLET_TRANSACTION_STATUSES)
    .optional(),
  currency: currencySchema.optional(),
  search: z.string().trim().max(120).optional(),
});

export type TransactionFilter = z.infer<typeof transactionFilterSchema>;

/** A seat's hold on a match stake (POST /api/wallet/games/hold). */
export const stakeHoldSchema = z.object({
  roomId: z.string().min(1).max(64),
  amountMinor: amountSchema,
  currency: currencySchema,
  idempotencyKey: idempotencyKeySchema,
});

export type StakeHoldInput = z.infer<typeof stakeHoldSchema>;

/** Releasing one's own seat before the match starts (cancel route body). */
export const stakeCancelSchema = z.object({
  idempotencyKey: idempotencyKeySchema,
});

export type StakeCancelInput = z.infer<typeof stakeCancelSchema>;

const roomIdSchema = z.string().min(1).max(64);
const seatIdSchema = z.string().min(8).max(64);

/**
 * What the game server says about a paid match. Never an amount to win: only
 * who sits, who leaves, and the price each player agreed to.
 */
export const paidMatchActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("open"),
    roomId: roomIdSchema,
    gameId: z.string().refine(isGameId, "Unknown game id"),
    amount: amountSchema,
    unit: z.literal("points"),
    split: z.array(z.number()).max(10),
    players: z.number().int().min(2).max(10),
    userId: z.string().min(1).max(64),
    seatId: seatIdSchema,
  }),
  z.object({
    action: z.literal("enter"),
    roomId: roomIdSchema,
    amount: amountSchema,
    userId: z.string().min(1).max(64),
    seatId: seatIdSchema,
    hostId: z.string().max(64),
  }),
  z.object({ action: z.literal("leave"), roomId: roomIdSchema, seatId: seatIdSchema }),
  z.object({
    action: z.literal("start"),
    roomId: roomIdSchema,
    seatIds: z.array(seatIdSchema).min(2).max(10),
  }),
  z.object({
    action: z.literal("void"),
    roomId: roomIdSchema,
    reason: z.enum(["closed", "outage", "abandoned"]),
  }),
  z.object({
    action: z.literal("check"),
    rooms: z
      .array(z.object({ roomId: roomIdSchema, seatIds: z.array(seatIdSchema).max(10) }))
      .max(10_000),
  }),
]);

// ---------------------------------------------------------------------------
// Manual points — the provider-free replacement surface.
// ---------------------------------------------------------------------------

/** POST /api/wallet/withdrawals — request a manual payout. */
export const withdrawalRequestSchema = z.object({
  points: amountSchema,
  note: z.string().trim().max(240).optional(),
  idempotencyKey: idempotencyKeySchema,
});

export type WithdrawalRequestInput = z.infer<typeof withdrawalRequestSchema>;

/** POST /api/wallet/deposits — « J'ai payé ». */
export const depositRequestSchema = z.object({
  moneyMinor: amountSchema,
  currency: z.enum(MONEY_CODES),
  /** The points the player read on the screen: refused if the price changed since. */
  points: amountSchema,
  reference: z
    .string()
    .transform((value) => value.replace(/\s/g, "").toUpperCase())
    .pipe(z.string().regex(/^[A-Z0-9][A-Z0-9./_-]{3,39}$/, "Invalid reference")),
  payerNumber: z
    .string()
    .transform((value) => value.replace(/[\s.-]/g, ""))
    .pipe(z.string().regex(/^\+?\d{8,15}$/, "Invalid phone number")),
  idempotencyKey: idempotencyKeySchema,
});

const adminReasonSchema = z
  .string()
  .trim()
  .min(3, "A reason is required")
  .max(240, "Reason is too long");

const adjustment = {
  targetUserId: z.string().min(1).max(64),
  amount: amountSchema,
  idempotencyKey: idempotencyKeySchema,
};

/**
 * Admin manual credit/debit. A sale has a price, in the currency of the
 * tariffs the administrator saw, and may go without a reason; the others have
 * a reason and no price. Points are taken back only by a correction.
 */
export const adminAdjustPointsSchema = z.discriminatedUnion("kind", [
  z.strictObject({
    ...adjustment,
    kind: z.literal("sale"),
    direction: z.literal("credit"),
    moneyMinor: amountSchema,
    currency: z.enum(MONEY_CODES),
    reason: z.string().trim().max(240, "Reason is too long").transform((reason) => reason || "Vente"),
  }),
  z.strictObject({ ...adjustment, kind: z.literal("gift"), direction: z.literal("credit"), reason: adminReasonSchema }),
  z.strictObject({ ...adjustment, kind: z.literal("correction"), direction: z.enum(["credit", "debit"]), reason: adminReasonSchema }),
]);

export type AdminAdjustPointsInput = z.infer<typeof adminAdjustPointsSchema>;

/** The only way to make points, or to take a recharge back. */
export const budgetRechargeSchema = z.object({
  amount: amountSchema,
  direction: z.enum(["add", "remove"]),
  reason: adminReasonSchema,
  idempotencyKey: idempotencyKeySchema,
});

/** « Budget bas » at this number of points or under; null: no warning. */
export const budgetAlertSchema = z.object({ alert: amountSchema.nullable() });

/** Admin tariff update. */
export const walletSettingsUpdateSchema = z.object({
  currency: z.enum(MONEY_CODES),
  buyMinorPerPoint: z.number().int().positive().max(1_000_000).nullable(),
  sellMinorPerPoint: z.number().int().positive().max(1_000_000),
  minWithdrawalPoints: amountSchema,
  contactInstructions: z.string().trim().max(2000),
});

/** The rules of the paid matches; null is « not chosen yet ». */
export const paidSettingsSchema = z.object({
  paidOpen: z.boolean(),
  paidRakeBps: z.number().int().min(0).max(9_999).nullable(),
  paidReturnSeconds: z.union([z.literal(30), z.literal(120)]).nullable(),
  minStakePoints: amountSchema,
  maxStakePoints: amountSchema,
  paidQuickPrices: z.array(amountSchema).max(3),
});

export type WalletSettingsUpdateInput = z.infer<
  typeof walletSettingsUpdateSchema
>;

/** Admin withdrawal decision (rejection reason is mandatory). */
export const withdrawalDecisionSchema = z.object({
  reason: z.string().trim().max(240).optional(),
});

