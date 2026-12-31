import type { Metadata } from "next";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";

import ArcadeShell from "@/components/arcade-shell";
import { isAgent, listOpenAgents } from "@/lib/agents/agents";
import { getOpenAgents } from "@/lib/agents/settings";
import { auth } from "@/lib/auth";
import { getProfileByUserId } from "@/lib/profile/queries";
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
import { listDepositsForUser } from "@/lib/wallet/deposit-requests";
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
  searchParams: Promise<{ tab?: string | string[]; agent?: string | string[] }>;
}) {
  const { tab, agent } = await searchParams;
  const session = await auth.api.getSession({
    headers: await headers(),
  });
  if (!session) {
    redirect("/sign-in");
  }

  // An agent sells and buys back points on their own pages.
  if (await isAgent(session.user.id)) redirect("/agent");

  // Last net: an entry kept for hours at a table nobody knows any more.
  await refundForgottenStakes(session.user.id);

  const [overview, settings, withdrawals, deposits, transactions, rates, jar] = await Promise.all([
    getWalletOverview(session.user.id),
    getWalletSettings(),
    listWithdrawalRequestsForUser(session.user.id),
    listDepositsForUser(session.user.id),
    listTransactionsForUser(session.user.id, { page: 1, pageSize: 6 }),
    getRates(),
    cookies(),
  ]);

  const [referral, open, profile] = await Promise.all([referralFor(session.user), getOpenAgents(), getProfileByUserId(session.user.id)]);
  const agents = open &&
    profile && {
      list: await listOpenAgents(),
      rulesRead: overview.wallet.agentRulesAt !== null,
      username: profile.username,
      code: typeof agent === "string" && /^\d{4,9}$/.test(agent) ? agent : "",
    };

  return (
    <ArcadeShell>
      <WalletPageClient
        agents={agents}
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
          giftMinor: overview.giftMinor,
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
          closed: settings.closed.filter((rule) => /^(deposit|withdrawal):/.test(rule)),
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
        initialDeposits={deposits}
        initialTransactions={transactions}
      />
    </ArcadeShell>
  );
}
