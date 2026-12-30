import type { Metadata } from "next";

import { Movements } from "@/components/admin/movements";
import { requireAdminSession } from "@/lib/admin/session";
import type { RawParams } from "@/lib/admin/url-params";

export const metadata: Metadata = {
  title: "Mouvements — Administration",
};

export default async function AdminTransactionsPage({ searchParams }: { searchParams: RawParams }) {
  await requireAdminSession();
  return <Movements searchParams={searchParams} />;
}
