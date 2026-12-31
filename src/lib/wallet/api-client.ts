/**
 * Typed fetch layer for the wallet UI — the ONLY way the browser
 * talks to the wallet API. Every error carries the server's
 * machine-readable `code` (insufficient_funds, rate_limited,
 * idempotency_conflict, …) so panels can react precisely instead of
 * parsing prose. Amounts are always INTEGER MINOR UNITS.
 *
 * Type-only imports from the server modules — nothing server-side
 * executes in the browser.
 */

import type { WalletErrorCode } from "@/lib/wallet/errors";
import type { TransactionRow } from "@/lib/wallet/engine";
import type { TransactionListRow } from "@/lib/wallet/queries";
import type { CurrencyInfo } from "@/lib/wallet/currencies";
import type { listDepositsForUser } from "@/lib/wallet/deposit-requests";
import type { WalletRow } from "@/lib/wallet/wallet";
import type { getLedgerForTransaction } from "@/lib/wallet/ledger";

export class WalletApiError extends Error {
  readonly code: WalletErrorCode;
  readonly status: number;
  readonly details?: Record<string, unknown>;

  constructor(
    message: string,
    code: WalletErrorCode,
    status: number,
    details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = "WalletApiError";
    this.code = code;
    this.status = status;
    this.details = details;
  }
}

async function request<T>(
  path: string,
  init?: RequestInit & { json?: unknown },
): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, {
      method: init?.method ?? "GET",
      headers:
        init?.json !== undefined
          ? { "Content-Type": "application/json" }
          : (init?.headers ?? {}),
      body: init?.json !== undefined ? JSON.stringify(init.json) : init?.body,
      cache: "no-store",
    });
  } catch {
    throw new WalletApiError(
      "Network error — check your connection and try again.",
      "internal",
      0,
    );
  }

  const data: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const error = (data as { error?: Record<string, unknown> } | null)?.error;
    throw new WalletApiError(
      typeof error?.message === "string"
        ? error.message
        : "Something went wrong. Please try again.",
      (typeof error?.code === "string" ? error.code : "internal") as WalletErrorCode,
      response.status,
      (error?.details as Record<string, unknown> | undefined) ?? undefined,
    );
  }
  return data as T;
}

// ---- response shapes ----------------------------------------------------

export interface OverviewResponse {
  wallet: WalletRow;
  balanceMinor: number;
  /** The part which can be played but not withdrawn. */
  giftMinor: number;
  currency: CurrencyInfo | null;
}

export interface TransactionListResponse {
  rows: TransactionListRow[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export type LedgerRow = Awaited<ReturnType<typeof getLedgerForTransaction>>[number];

export interface TransactionDetailResponse {
  transaction: TransactionRow;
  ledger: LedgerRow[];
}

/** Public tariff rows — no admin identifiers. */
export interface WalletSettingsDto {
  /** What an administrator closed: `deposit:agent`, `withdrawal:system`… */
  closed: string[];
  pointsCurrency: string;
  currency: string;
  /** Null until the administrator chooses a price. */
  buyMinorPerPoint: number | null;
  sellMinorPerPoint: number;
  minWithdrawalPoints: number;
  minStakePoints: number;
  maxStakePoints: number;
  contactInstructions: string;
}

/** Withdrawal request as serialized by the API (dates are ISO strings)
 *  or handed straight from a Server Component (Date objects). */
export interface WithdrawalRequestDto {
  id: string;
  amountMinor: number;
  currency: string;
  /** Fixed when the request was sent; null on the oldest ones. */
  payoutMinor: number | null;
  payoutCurrency: string | null;
  status: "pending" | "approved" | "paid" | "rejected";
  userNote: string | null;
  adminNote: string | null;
  createdAt: string | Date;
  updatedAt: string | Date;
  decidedAt: string | Date | null;
  paidAt: string | Date | null;
}

/** A purchase; `createdAt` is an ISO string when it comes from the API. */
type DepositRow = Awaited<ReturnType<typeof listDepositsForUser>>[number];
export type DepositDto = Omit<DepositRow, "createdAt"> & { createdAt: string | Date };

export interface WithdrawalRequestCreateResponse {
  request: WithdrawalRequestDto;
  balanceMinor: number;
  duplicate: boolean;
}

// ---- endpoints ----------------------------------------------------------

export const walletApi = {
  overview: () => request<OverviewResponse>("/api/wallet"),

  transactions: (params: Record<string, string | number | undefined>) => {
    const search = new URLSearchParams();
    for (const [key, value] of Object.entries(params)) {
      if (value !== undefined && value !== "") search.set(key, String(value));
    }
    const query = search.toString();
    return request<TransactionListResponse>(
      `/api/wallet/transactions${query ? `?${query}` : ""}`,
    );
  },

  detail: (id: string) =>
    request<TransactionDetailResponse>(`/api/wallet/transactions/${id}`),

  settings: () => request<{ settings: WalletSettingsDto }>("/api/wallet/settings"),

  withdrawalRequests: () =>
    request<{ requests: WithdrawalRequestDto[] }>("/api/wallet/withdrawals"),

  deposits: () => request<{ deposits: DepositDto[] }>("/api/wallet/deposits"),

  createDeposit: (body: {
    moneyMinor: number;
    currency: string;
    points: number;
    reference: string;
    payerNumber: string;
    idempotencyKey: string;
  }) => request<{ duplicate: boolean }>("/api/wallet/deposits", { method: "POST", json: body }),

  cancelDeposit: (id: string) => request<{ ok: true }>(`/api/wallet/deposits/${id}`, { method: "DELETE" }),

  createWithdrawalRequest: (body: {
    points: number;
    note?: string;
    /** The code secret. */
    code: string;
    idempotencyKey: string;
  }) =>
    request<WithdrawalRequestCreateResponse>("/api/wallet/withdrawals", {
      method: "POST",
      json: body,
    }),
};

/** Every transfer-relevant status still awaiting an outcome. */
export function isPendingStatus(status: string): boolean {
  return status === "created" || status === "pending" || status === "processing";
}
