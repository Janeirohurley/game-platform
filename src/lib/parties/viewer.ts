import { cookies, headers } from "next/headers";

import { auth } from "@/lib/auth";
import { getRealtimeIdentityForUser } from "@/lib/profile/queries";
import { MONEY_CODES } from "@/lib/wallet/currencies";
import { getPaidRules } from "@/lib/wallet/paid-rules";
import { getRates, type MoneyView } from "@/lib/wallet/rates";

/** What the cards of the matches need to know about whoever looks at them. */
export interface PartyViewer {
  signedIn: boolean;
  /** The country of their own profile, empty without one. */
  country: string;
  paidOpen: boolean;
  /** What one point costs, read in the currency they chose; null: no price. */
  worth: { minorPerPoint: number; currency: string; view: MoneyView | null } | null;
}

export async function getPartyViewer(): Promise<PartyViewer> {
  const [session, paid, jar] = await Promise.all([
    auth.api.getSession({ headers: await headers() }),
    getPaidRules(),
    cookies(),
  ]);
  const identity = session ? await getRealtimeIdentityForUser(session.user.id) : null;
  const buy = paid?.buy ?? null;
  const chosen = MONEY_CODES.find((code) => code === jar.get("monnaie")?.value);
  const rates = buy && chosen && chosen !== buy.currency ? await getRates() : null;
  return {
    signedIn: Boolean(session),
    country: identity?.countryCode ?? "",
    paidOpen: paid !== null,
    worth: buy && { ...buy, view: rates && chosen ? { currency: chosen, rates } : null },
  };
}
