import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";

import { AdminDoor } from "@/components/admin/admin-door";
import { adminCodeOf } from "@/lib/admin/app-code";
import { auth } from "@/lib/auth";

export const metadata: Metadata = { title: "Code d’administration" };

/** Outside of /admin, which sends here until the code is typed. */
export default async function AdminCodePage() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/sign-in?redirect=/admin");
  if (session.user.role !== "admin") redirect("/admin");
  return <AdminDoor known={(await adminCodeOf(session.user.id)) !== undefined} />;
}
