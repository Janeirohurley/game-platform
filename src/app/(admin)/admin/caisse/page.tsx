import type { Metadata } from "next";

import { BudgetTab } from "@/components/admin/budget-tab";
import { ComptaTab } from "@/components/admin/compta-tab";
import { requireAdminSession } from "@/lib/admin/session";
import { readParams, type RawParams } from "@/lib/admin/url-params";

export const metadata: Metadata = {
  title: "Compte du site — Administration",
};

/** The budget of points of the site, or its money. */
export default async function AdminSiteAccountPage({ searchParams }: { searchParams: RawParams }) {
  await requireAdminSession();
  const { oneOf } = await readParams(searchParams);
  return oneOf("onglet", ["compta"] as const) ? <ComptaTab searchParams={searchParams} /> : <BudgetTab searchParams={searchParams} />;
}
