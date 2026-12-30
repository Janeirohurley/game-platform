import type { Metadata } from "next";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";

import ArcadeShell from "@/components/arcade-shell";
import { auth } from "@/lib/auth";
import { getCurrency, MONEY_CODES } from "@/lib/wallet/currencies";
import { POINTS_CURRENCY, isWithdrawalRequestStatus } from "@/lib/wallet/points-types";
import {
  getWalletOverview,
  listTransactionsForUser,
} from "@/lib/wallet/queries";
import { referralFor } from "@/lib/referral/referrals";
import { refundForgottenStakes } from "@/lib/wallet/match-stakes";
import { getRates } from "@/lib/wallet/rates";
import { getWalletSettings } from "@/lib/wallet/settings";
import { listWithdrawalRequestsForUser } from "@/lib/wallet/withdrawal-requests";
import WalletPageClient from "./wallet-page-client";

export const metadata: Metadata = { title: "Tes points" };

/**
 * Points page — server shell: session check (belt-and-braces on top of
 * the (protected) layout) + initial data so the first paint shows the
 * real balance, tariff, request queue and history with no loading flash.
 */
export default async function WalletPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string | string[] }>;
}) {
  const { tab } = await searchParams;
  const session = await auth.api.getSession({
    headers: await headers(),
  });
  if (!session) {
    redirect("/sign-in");
  }

  // Last net: an entry kept for hours at a table nobody knows any more.
  await refundForgottenStakes(session.user.id);

  const [overview, settings, withdrawals, transactions, rates, jar] = await Promise.all([
    getWalletOverview(session.user.id),
    getWalletSettings(),
    listWithdrawalRequestsForUser(session.user.id),
    listTransactionsForUser(session.user.id, { page: 1, pageSize: 6 }),
    getRates(),
    cookies(),
  ]);

  const referral = await referralFor(session.user);

  return (
    <ArcadeShell>
      <WalletPageClient
        rates={rates}
        askedTab={tab}
        initialCurrency={MONEY_CODES.find((code) => code === jar.get("monnaie")?.value) ?? settings.currency}
        invite={
          referral && {
            inviterAmount: referral.inviterAmount,
            friendAmount: referral.friendAmount,
          }
        }
        initialOverview={{
          wallet: overview.wallet,
          balanceMinor: overview.balanceMinor,
          currency: getCurrency(overview.wallet.currency),
        }}
        initialSettings={{
          pointsCurrency: POINTS_CURRENCY,
          currency: settings.currency,
          buyMinorPerPoint: settings.buyMinorPerPoint,
          sellMinorPerPoint: settings.sellMinorPerPoint,
          minWithdrawalPoints: settings.minWithdrawalPoints,
          minStakePoints: settings.minStakePoints,
          maxStakePoints: settings.maxStakePoints,
          contactInstructions: settings.contactInstructions,
        }}
        initialWithdrawals={withdrawals.map((request) => ({
          id: request.id,
          amountMinor: request.amountMinor,
          currency: request.currency,
        payoutMinor: request.payoutMinor,
        payoutCurrency: request.payoutCurrency,
          status: isWithdrawalRequestStatus(request.status)
            ? request.status
            : "pending",
          userNote: request.userNote,
          adminNote: request.adminNote,
          createdAt: request.createdAt,
          updatedAt: request.updatedAt,
          decidedAt: request.decidedAt,
          paidAt: request.paidAt,
        }))}
        initialTransactions={transactions}
      />
    </ArcadeShell>
  );
}
