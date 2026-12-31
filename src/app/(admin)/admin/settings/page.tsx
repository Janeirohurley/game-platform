import type { Metadata } from "next";

import { BudgetAlertForm } from "@/components/admin/budget-alert-form";
import { RuleSwitch } from "@/components/admin/rule-switches";
import { BLOCK, HINT, LINES, PageHeader, TITLE } from "@/components/admin/ui";
import { PaidSettingsForm } from "@/components/admin/paid-settings-form";
import { ReferralSettingsForm } from "@/components/admin/referral-settings-form";
import { ReferralDecisions } from "@/components/admin/referral-decisions";
import { SettingsTabs } from "@/components/admin/settings-tabs";
import { WalletSettingsForm } from "@/components/admin/wallet-settings-form";
import { targetOf } from "@/lib/admin/audit";
import { formatDay } from "@/lib/admin/format";
import { requireAdminSession } from "@/lib/admin/session";
import { readParams, type RawParams } from "@/lib/admin/url-params";
import { listUndecided } from "@/lib/referral/referrals";
import { countReferrals, getReferralSettings, isComplete } from "@/lib/referral/settings";
import { getOpenAgents } from "@/lib/agents/settings";
import { getRates } from "@/lib/wallet/rates";
import { getWalletSettings } from "@/lib/wallet/settings";
import { cn } from "cn";

export const metadata: Metadata = {
  title: "Tarifs — Administration",
};

async function changeText({ updatedBy, updatedAt }: { updatedBy: string | null; updatedAt: Date | null }) {
  return updatedBy && updatedAt ? `${formatDay(updatedAt)}, par ${(await targetOf(updatedBy)).name}` : null;
}

async function ReferralSettings() {
  const [settings, undecided] = await Promise.all([getReferralSettings(), listUndecided()]);
  const { open, inviterAmount, friendAmount, maxPaid, unlimited } = settings;
  return (
    <>
      <PageHeader title="Tarifs" subtitle="Les cadeaux du parrainage." phoneSubtitle="Les cadeaux du parrainage" />
      <SettingsTabs open="referral" />
      {undecided.length > 0 && (
        <ReferralDecisions
          ready={isComplete(settings)}
          list={undecided.map(({ at, ...row }) => ({ ...row, when: formatDay(at) }))}
        />
      )}
      <ReferralSettingsForm
        initial={{ open, inviterAmount, friendAmount, maxPaid, unlimited }}
        totals={await countReferrals()}
        lastChange={await changeText(settings)}
      />
    </>
  );
}

async function PaidSettings() {
  const settings = await getWalletSettings();
  return (
    <>
      <PageHeader title="Tarifs" subtitle="Ces réglages valent pour les nouvelles tables. Une partie ouverte garde les siens." />
      <SettingsTabs open="paid" />
      <PaidSettingsForm
        initial={{
          paidOpen: settings.paidOpen,
          paidRakeBps: settings.paidRakeBps,
          paidReturnSeconds: settings.paidReturnSeconds,
          minStakePoints: settings.minStakePoints,
          maxStakePoints: settings.maxStakePoints,
          paidQuickPrices: settings.paidQuickPrices,
        }}
        price={settings.buyMinorPerPoint === null ? null : { minor: settings.buyMinorPerPoint, currency: settings.currency }}
        lastChange={await changeText(settings)}
      />
    </>
  );
}

const WAYS = [
  ["deposit:system", "Dépôt avec le système", "Le joueur paie par téléphone"],
  ["deposit:agent", "Dépôt avec un agent", "Le joueur donne l’argent en main"],
  ["withdrawal:system", "Retrait avec le système", "Le joueur est payé sur son téléphone"],
  ["withdrawal:agent", "Retrait avec un agent", "L’agent donne l’argent en main"],
] as const;

/** Closed: nothing new. The requests already sent stay, and can be finished. */
function Ways({ closed, agents }: { closed: string[]; agents: boolean }) {
  return (
    <section className={cn(BLOCK, "mb-4 px-4 py-3.5 lg:px-6 lg:py-5")}>
      <h2 className={TITLE}>Dépôts et retraits</h2>
      <p className={cn(HINT, "mt-1")}>
        Fermé, un joueur ne peut plus en demander. Les demandes déjà envoyées restent à finir.
        {!agents && " Tous les agents sont fermés dans Réglages agents."}
      </p>
      <ul className={cn(LINES, "mt-1.5 lg:grid lg:grid-cols-2 lg:gap-x-12")}>
        {WAYS.map(([rule, title, text]) => (
          <li key={rule} className="flex items-center justify-between gap-3 py-2">
            <span className="min-w-0 font-bold">
              {title}
              <span className={cn(HINT, "block font-medium")}>{text}</span>
            </span>
            <RuleSwitch rule={rule} label={title} open={!closed.includes(rule)} />
          </li>
        ))}
      </ul>
    </section>
  );
}

/**
 * Tariffs are data: every rate the points layer uses is edited here, then
 * read back by the user screens and the withdrawal service.
 */
export default async function AdminSettingsPage({ searchParams }: { searchParams: RawParams }) {
  await requireAdminSession();
  const tab = (await readParams(searchParams)).oneOf("onglet", ["parrainage", "payantes"]);
  if (tab === "parrainage") return <ReferralSettings />;
  if (tab === "payantes") return <PaidSettings />;

  const [settings, rates, agents] = await Promise.all([getWalletSettings(), getRates(), getOpenAgents()]);

  return (
    <>
      <PageHeader
        title="Tarifs"
        subtitle="Ces réglages valent tout de suite, pour les nouvelles demandes."
        phoneSubtitle="Vaut tout de suite, pour les nouvelles demandes"
      />
      <SettingsTabs open="prices" />
      <Ways closed={settings.closed} agents={agents !== null} />
      <WalletSettingsForm
        rates={rates}
        lastChange={await changeText(settings)}
        initial={{
          currency: settings.currency,
          buyMinorPerPoint: settings.buyMinorPerPoint,
          sellMinorPerPoint: settings.sellMinorPerPoint,
          minWithdrawalPoints: settings.minWithdrawalPoints,
          contactInstructions: settings.contactInstructions,
        }}
      />
      <BudgetAlertForm initial={settings.budgetAlertPoints} />
    </>
  );
}
