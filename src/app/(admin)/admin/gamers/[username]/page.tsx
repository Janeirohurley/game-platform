import { notFound, redirect } from "next/navigation";

import { accountOfTag } from "@/lib/admin/dossier-queries";
import { requireAdminSession } from "@/lib/admin/session";

/** The old address of a player: the file goes by account, a username can change. */
export default async function AdminGamerPage({ params }: { params: Promise<{ username: string }> }) {
  await requireAdminSession();
  const id = await accountOfTag(decodeURIComponent((await params).username));
  if (!id) notFound();
  redirect(`/admin/comptes/${id}`);
}
