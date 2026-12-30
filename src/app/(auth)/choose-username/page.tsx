import { headers } from "next/headers";
import { redirect } from "next/navigation";

import { auth } from "@/lib/auth";
import { sanitizeCallbackUrl } from "@/lib/validation/redirect";
import { ChooseUsernameForm } from "./choose-username-form";

/** Only for accounts created by a sign-in link, which have no name yet. */
export default async function ChooseUsernamePage({
  searchParams,
}: {
  searchParams: Promise<{ redirect?: string | string[] }>;
}) {
  const raw = (await searchParams).redirect;
  const redirectTo = sanitizeCallbackUrl(Array.isArray(raw) ? raw[0] : raw);

  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) {
    redirect(`/sign-in?redirect=${encodeURIComponent(redirectTo)}`);
  }
  if (session.user.name.trim()) redirect(redirectTo);

  return <ChooseUsernameForm redirectTo={redirectTo} />;
}
