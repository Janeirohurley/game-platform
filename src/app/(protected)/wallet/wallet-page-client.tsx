"use client";

import { useCallback, useState } from "react";
import { Tabs } from "@base-ui/react/tabs";
import { Lock, RotateCw } from "lucide-react";

import { BUTTON, BUTTON_YELLOW, FOCUS } from "@/components/arcade-styles";
import { Coin, CoinTable } from "@/components/coins";
import { AgentBuy, AgentRequest, AgentWithdraw, Ways, type AgentsView, type Way } from "@/components/agents/with-agent";
import { InviteCard, type InviteGift } from "@/components/referral/invite-card";
import { BuyPointsPanel } from "@/components/wallet/buy-points-panel";
import { CurrencySelect, Flag } from "@/components/wallet/currency-select";
import { Frost, FrozenCoins } from "@/components/wallet/frozen-coins";
import { FrozenPoints, pointsAreFree, TouchLock } from "@/components/wallet/frozen-points";
import { TransactionDetailDialog } from "@/components/wallet/transaction-detail-dialog";
import { TransactionsList } from "@/components/wallet/transactions-list";
import { WithdrawPointsPanel } from "@/components/wallet/withdraw-points-panel";
import {
  BUTTON_MAUVE,
  BUTTON_ROUND,
  CARD,
  count,
  LILITA,
  LINES,
  points,
  showWalletError,
  wide,
} from "@/components/wallet/wallet-shared";
import {
  walletApi,
  type DepositDto,
  type OverviewResponse,
  type TransactionListResponse,
  type WalletSettingsDto,
  type WithdrawalRequestDto,
} from "@/lib/wallet/api-client";
import { pointPrices } from "@/lib/wallet/prices";
import type { Rates } from "@/lib/wallet/rates";
import { cn } from "cn";

type Tab = "balance" | "buy" | "withdraw" | "history";

const TABS: { id: Tab; label: string; text: string }[] = [
  { id: "balance", label: "Solde", text: "La réserve qui sert à miser entre amis." },
  {
    id: "buy",
    label: "Acheter",
    text: "Tu paies en dehors du site, puis tes points arrivent.",
  },
  {
    id: "withdraw",
    label: "Retirer",
    text: "Tes points sont mis de côté dès que tu envoies la demande.",
  },
  { id: "history", label: "Historique", text: "Tout ce qui est entré et sorti de ton solde." },
];

export default function WalletPageClient({
  initialOverview,
  initialSettings,
  initialWithdrawals,
  initialDeposits,
  initialTransactions,
  invite,
  rates,
  initialCurrency,
  askedTab,
  agents,
}: {
  /** Null while the agents are closed. */
  agents: AgentsView | null;
  /** The tab of the link that led here. */
  askedTab?: string | string[];
  /** Null: no rates today, the prices stay in the currency of the site. */
  rates: Rates | null;
  /** The one chosen last time on this device. */
  initialCurrency: string;
  /** Null while the referral is closed. */
  invite: InviteGift | null;
  initialOverview: OverviewResponse;
  initialSettings: WalletSettingsDto;
  initialWithdrawals: WithdrawalRequestDto[];
  initialDeposits: DepositDto[];
  initialTransactions: TransactionListResponse;
}) {
  const [balance, setBalance] = useState(initialOverview.balanceMinor);
  const [gift, setGift] = useState(initialOverview.giftMinor);
  /** An administrator froze the points: nothing comes in, nothing goes out. */
  const [frozen, setFrozen] = useState(initialOverview.wallet.status !== "active");
  const [frozenReason, setFrozenReason] = useState(initialOverview.wallet.frozenReason ?? null);
  const [settings, setSettings] = useState(initialSettings);
  const [withdrawals, setWithdrawals] = useState(initialWithdrawals);
  const [deposits, setDeposits] = useState(initialDeposits);
  const [asked, setTab] = useState<Tab>(
    TABS.find(({ id }) => id === askedTab)?.id ?? "balance",
  );
  const isShut = (id: Tab) => frozen && (id === "buy" || id === "withdraw");
  const tab = isShut(asked) ? "balance" : asked;
  const [detailId, setDetailId] = useState<string | null>(null);
  const [refreshToken, setRefreshToken] = useState(0);
  const [refreshing, setRefreshing] = useState(false);

  const refreshAll = useCallback(async () => {
    setRefreshing(true);
    try {
      const [nextOverview, nextSettings, nextWithdrawals, nextDeposits] = await Promise.all([
        walletApi.overview(),
        walletApi.settings(),
        walletApi.withdrawalRequests(),
        walletApi.deposits(),
      ]);
      setBalance(nextOverview.balanceMinor);
      setGift(nextOverview.giftMinor);
      setFrozen(nextOverview.wallet.status !== "active");
      setFrozenReason(nextOverview.wallet.frozenReason ?? null);
      setSettings(nextSettings.settings);
      setWithdrawals(nextWithdrawals.requests);
      setDeposits(nextDeposits.deposits);
      setRefreshToken((value) => value + 1);
    } catch (error) {
      showWalletError(error);
    } finally {
      setRefreshing(false);
    }
  }, []);

  const [way, setWay] = useState<Way>(agents?.code ? "agent" : "system");
  const [rulesRead, setRulesRead] = useState(agents?.rulesRead ?? false);
  const rules = { rulesRead, onRulesRead: useCallback(() => setRulesRead(true), []) };
  const changed = useCallback(() => void refreshAll(), [refreshAll]);
  const isClosed = (kind: "deposit" | "withdrawal", way: Way) => settings.closed.includes(`${kind}:${way}`);
  /** The chosen way, or the other one when only that one is open. */
  const wayOf = (kind: "deposit" | "withdrawal"): Way => {
    if (!agents) return "system";
    const other = way === "agent" ? "system" : "agent";
    return isClosed(kind, way) && !isClosed(kind, other) ? other : way;
  };
  const ways = (kind: "deposit" | "withdrawal", system: string) =>
    agents && (
      <Ways value={wayOf(kind)} onChange={setWay} system={system} closed={(["system", "agent"] as const).filter((one) => isClosed(kind, one))} />
    );

  const [currency, setCurrency] = useState(initialCurrency);
  const chooseCurrency = (code: string) => {
    setCurrency(code);
    document.cookie = `monnaie=${code}; path=/; max-age=31536000; samesite=lax`;
  };
  const view = rates && currency !== settings.currency ? { currency, rates } : null;
  const prices = pointPrices(settings, view);
  const reference = pointPrices(settings);
  const note = view && (
    <p className="mb-4 px-2 text-[14px] leading-5 font-medium text-[#cfc4f3] lg:text-base">
      Prix convertis avec yadio.io, ils changent un peu chaque jour. Les vrais prix sont en {settings.currency} :{" "}
      {settings.buyMinorPerPoint !== null && <>achat, {wide(reference.buy)} ; </>}
      retrait, {wide(reference.sell)}.
    </p>
  );
  const refresh = (className: string) => (
    <button
      type="button"
      aria-label="Actualiser"
      title="Actualiser"
      disabled={refreshing}
      onClick={() => void refreshAll()}
      className={cn(BUTTON_ROUND, className)}
    >
      <RotateCw
        aria-hidden="true"
        strokeWidth={2.4}
        className={cn(
          "size-[52%]",
          refreshing && "animate-spin motion-reduce:animate-none",
        )}
      />
    </button>
  );

  return (
    <div className="flex-1 px-3 pb-12 lg:px-10 lg:pt-3 lg:pb-16">
      <div className="mx-auto max-w-[1249px]">
        <div className="flex items-center gap-10 px-[5px] lg:px-0">
          <h1 className={cn(LILITA, "text-[34px] leading-[43px] lg:text-[54px] lg:leading-[68px]")}>
            Tes points
          </h1>
          <p className="text-[18px] text-[#cfc4f3] max-lg:hidden">
            {frozen && tab === "balance" ? "Tes points sont bloqués pour le moment." : TABS.find(({ id }) => id === tab)?.text}
          </p>
          {rates && (
            <CurrencySelect
              value={currency}
              onChange={chooseCurrency}
              className={cn(
                "ml-auto cursor-pointer gap-2 rounded-full border-white/20 bg-[#191338] px-3 text-[15px] font-bold text-white hover:bg-[#2b2158] data-[size=default]:h-11 dark:bg-[#191338] dark:hover:bg-[#2b2158] [&>svg]:text-white",
                FOCUS,
              )}
            >
              <Flag code={currency} className="size-6" />
              {currency}
            </CurrencySelect>
          )}
        </div>

        {agents && <AgentRequest {...rules} onChanged={changed} />}

        <Tabs.Root
          value={tab}
          onValueChange={(value) => setTab(value as Tab)}
          className="relative mt-[9px] lg:mt-[15px]"
        >
          <Tabs.List className="flex rounded-full bg-[#271c56] p-1 lg:w-[522px]">
            {TABS.map(({ id, label }) => (
              <Tabs.Tab
                key={id}
                value={id}
                disabled={isShut(id)}
                className={cn(
                  "data-disabled:cursor-not-allowed data-disabled:text-[#8f86a6] data-disabled:hover:bg-transparent h-9 grow cursor-pointer rounded-full px-2 text-[14.5px] font-semibold transition-colors not-data-active:hover:bg-white/10 data-active:bg-[#ffd54a] data-active:font-bold data-active:text-[#14102b] lg:h-11 lg:text-[17.5px] motion-reduce:transition-none",
                  FOCUS,
                )}
              >
                {label}
                {((id === "buy" && isClosed("deposit", wayOf("deposit"))) || (id === "withdraw" && isClosed("withdrawal", wayOf("withdrawal")))) && (
                  <>
                    <Lock aria-hidden="true" strokeWidth={2.8} className="ml-1 inline size-3.5 align-[-1.5px] max-[350px]:hidden lg:ml-1.5 lg:size-4" />
                    <span className="sr-only"> (fermé)</span>
                  </>
                )}
              </Tabs.Tab>
            ))}
          </Tabs.List>

          <Tabs.Panel value="balance" className="outline-none">
            {refresh("absolute top-[54px] right-[5px] z-10 size-10 lg:hidden")}
            <div className="grid lg:grid-cols-[minmax(0,1fr)_minmax(0,472px)] lg:gap-16">
              <section className="flex min-w-0 flex-col items-center text-center lg:pt-[56px]">
                {frozen ? (
                  <>
                    <Frost once />
                    <FrozenCoins empty={balance === 0} check={pointsAreFree} onFree={changed} className="mt-[42px] mb-9 w-[88%] max-w-[560px] lg:mt-6 lg:mb-14" />
                    <TouchLock className="mb-3 text-[#cfc4f3]" />
                  </>
                ) : (
                  <CoinTable
                    empty={balance === 0}
                    className="-mx-6 mt-[13px] w-[411px] max-w-none shrink-0 lg:mx-0 lg:mt-0 lg:w-full lg:max-w-[662px]"
                  />
                )}
                <div aria-live="polite" aria-busy={refreshing}>
                  <p className="-mt-0.5 text-base leading-6 font-medium text-[#cfc4f3] lg:mt-[9px] lg:text-[20px] lg:leading-7">
                    {frozen ? "Solde bloqué" : "Solde disponible"}
                  </p>
                  <p
                    className={cn(
                      LILITA,
                      frozen ? "text-[#a9a6b3]" : "text-[#ffd54a]",
                      // A long number still fits on a phone.
                      count(balance).length > 9
                        ? "text-[42px] lg:text-[70px]"
                        : "text-[57px] lg:text-[93px]",
                      "leading-[59px] lg:leading-[98px]",
                      refreshing && "opacity-60",
                    )}
                  >
                    {count(balance)}
                  </p>
                  <p className="text-[17px] leading-6 font-medium lg:text-[22px] lg:leading-7">
                    {balance === 1 ? "point" : "points"}
                  </p>
                </div>
                {frozen ? (
                  <FrozenPoints reason={frozenReason} />
                ) : (
                  <div className="mt-3.5 flex w-full flex-col gap-[17px] lg:mt-[27px] lg:flex-row lg:items-center lg:justify-center lg:gap-4 lg:pl-[108px]">
                    <button
                      type="button"
                      onClick={() => setTab("buy")}
                      className={cn(
                        BUTTON,
                        BUTTON_YELLOW,
                        "h-14 cursor-pointer text-[24px] shadow-[0_5px_0_#b87c00] lg:h-[63px] lg:w-[268px] lg:text-[26px]",
                      )}
                    >
                      Acheter des points
                    </button>
                    <button
                      type="button"
                      onClick={() => setTab("withdraw")}
                      className={cn(
                        BUTTON_MAUVE,
                        FOCUS,
                        "h-[50px] text-[17px] lg:h-[60px] lg:w-[224px] lg:text-[18px]",
                      )}
                    >
                      Demander un retrait
                    </button>
                    {refresh("ml-2 size-14 max-lg:hidden")}
                  </div>
                )}
              </section>

              <div className="mt-[23px] lg:mt-[39px]">
                <section className={cn(CARD, "pt-[18px] pb-[14px] lg:px-[34px] lg:pt-8 lg:pb-[18px]")}>
                  <h2 className={cn(LILITA, "text-[23px] leading-[25px] lg:text-[29px] lg:leading-7")}>
                    Prix du moment
                  </h2>
                  <p className="mt-1.5 text-base text-[#6b6380] max-lg:hidden">
                    Fixés par le système, pour les nouvelles demandes.
                  </p>
                  <dl className={cn(LINES, "mt-1.5 lg:mt-3")}>
                    {[
                      ["Acheter", wide(prices.buy)],
                      ["Retirer", wide(prices.sell)],
                      ["Retrait minimum", points(settings.minWithdrawalPoints)],
                      [
                        "Mise par partie",
                        `${count(settings.minStakePoints)} à ${points(settings.maxStakePoints)}`,
                      ],
                    ].map(([name, value]) => (
                      <div
                        key={name}
                        className="flex min-h-[37px] flex-wrap items-center justify-between gap-x-4 lg:min-h-[54px]"
                      >
                        <dt className="text-[15px] text-[#6b6380] lg:text-[17px]">{name}</dt>
                        <dd className="text-base font-bold lg:text-[19px]">{value}</dd>
                      </div>
                    ))}
                  </dl>
                </section>
                {note && <div className="mt-4">{note}</div>}
                {invite && <InviteCard gift={invite} />}
                {balance === 0 && !frozen && (
                  <div className="mt-14 flex h-[111px] items-center gap-4 rounded-[24px] bg-white/8 px-[26px] max-lg:hidden">
                    <Coin className="w-12" />
                    <p className="text-[17px] text-[#cfc4f3]">
                      <strong className="block text-[18px] text-white">
                        Tu n’as pas encore de points.
                      </strong>
                      Tu peux jouer sans miser.
                    </p>
                  </div>
                )}
              </div>
            </div>
          </Tabs.Panel>

        <Tabs.Panel value="buy" className="mt-[18px] outline-none lg:mt-[39px]">
          {note}
          {agents && wayOf("deposit") === "agent" ? (
            <AgentBuy agents={agents} ways={ways("deposit", "Tu paies par téléphone")} closed={isClosed("deposit", "agent")} {...rules} />
          ) : (
            <BuyPointsPanel settings={settings} view={view} deposits={deposits} ways={ways("deposit", "Tu paies par téléphone")} closed={isClosed("deposit", "system")} onChanged={changed} />
          )}
        </Tabs.Panel>

        <Tabs.Panel value="withdraw" className="mt-[18px] outline-none lg:mt-[39px]">
          {note}
          {agents && wayOf("withdrawal") === "agent" ? (
            <AgentWithdraw agents={agents} closed={isClosed("withdrawal", "agent")} ways={ways("withdrawal", "Payé sur ton téléphone")} {...rules} onRulesUnread={() => setRulesRead(false)} settings={settings} balance={balance - gift} gift={gift} onChanged={changed} />
          ) : (
            <WithdrawPointsPanel
              settings={settings}
              view={view}
              balance={balance - gift}
              gift={gift}
              requests={withdrawals}
              ways={ways("withdrawal", "Payé sur ton téléphone")}
              closed={isClosed("withdrawal", "system")}
              onChanged={changed}
            />
          )}
        </Tabs.Panel>

        <Tabs.Panel value="history" className="mt-4 outline-none lg:mt-8">
          <TransactionsList
            refreshToken={refreshToken}
            initial={initialTransactions}
            onOpen={setDetailId}
            onBuy={() => setTab("buy")}
          />
        </Tabs.Panel>
      </Tabs.Root>

      {detailId && (
        <TransactionDetailDialog
          key={detailId}
          transactionId={detailId}
          onClose={() => setDetailId(null)}
        />
      )}
      </div>
    </div>
  );
}
