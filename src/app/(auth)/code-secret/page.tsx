import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";

import { SecretCodeSettings } from "@/components/account/secret-code-settings";
import { hasSecretCode } from "@/lib/account/secret-code";
import { isAgent } from "@/lib/agents/agents";
import { auth } from "@/lib/auth";

export const metadata: Metadata = { title: "Code secret", referrer: "no-referrer" };

/** For players and agents. The link of the mail opens it too, for someone signed in. */
export default async function SecretCodePage({ searchParams }: { searchParams: Promise<{ lien?: string | string[] }> }) {
  const { lien } = await searchParams;
  const link = typeof lien === "string" ? lien : undefined;
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect(`/sign-in?redirect=${encodeURIComponent(link ? `/code-secret?lien=${link}` : "/code-secret")}`);
  const [exists, agent] = await Promise.all([hasSecretCode(session.user.id), isAgent(session.user.id)]);
  return <SecretCodeSettings exists={exists} link={exists ? link : undefined} back={agent ? "/agent" : "/wallet"} />;
}
