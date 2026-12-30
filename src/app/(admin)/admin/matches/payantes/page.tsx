import type { Metadata } from "next";

import { PaidMatches } from "@/components/admin/paid-matches";
import { requireAdminSession } from "@/lib/admin/session";
import type { RawParams } from "@/lib/admin/url-params";

export const metadata: Metadata = {
  title: "Parties payantes — Administration",
};

export default async function AdminPaidMatchesPage({ searchParams }: { searchParams: RawParams }) {
  await requireAdminSession();
  return <PaidMatches searchParams={searchParams} />;
}
