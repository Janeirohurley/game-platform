import { after } from "next/server";
import { eq } from "drizzle-orm";

import { AccountNews } from "@/emails/account-news";
import { db } from "@/lib/db";
import { user } from "@/lib/db/schema/auth";
import { profiles } from "@/lib/db/schema/profiles";
import { sendEmail } from "@/lib/email";
import { readClosedRules } from "@/lib/site-rules";
import { mailReason, mailRule, MAILS } from "./kinds";

type Details = Record<string, unknown>;
/** Only for an account which is erased now: nothing of it is left to read. */
type Known = { email: string; name: string };

/** Nobody receives mail there: the accounts made to try, and the erased ones. */
const NOWHERE = /(@|\.)(test|example|invalid|localhost|local)$/i;
/** A catcher on this machine takes them all. */
const caught = () => ["localhost", "127.0.0.1"].includes(process.env.SMTP_HOST ?? "");
export const isNowhere = (email: string) => NOWHERE.test(email) && !caught();

/** True when it left. Throws when the mail server refuses. */
export async function deliver(kind: string, userId: string, details: Details = {}, known?: Known): Promise<boolean> {
  const mail = MAILS[kind];
  if (!mail || (await readClosedRules()).includes(mailRule(kind))) return false;
  const [row] = await db
    .select({ email: user.email, name: user.name, tag: profiles.username, isBot: user.isBot })
    .from(user)
    .leftJoin(profiles, eq(profiles.userId, user.id))
    .where(eq(user.id, userId));
  const to = known?.email ?? row?.email;
  if (!to || row?.isBot || isNowhere(to)) return false;

  const site = process.env.BETTER_AUTH_URL ?? "http://localhost:3000";
  await sendEmail({
    to,
    subject: `${mail.title} · Game Arena`,
    react: AccountNews({
      username: known?.name ?? row?.tag ?? row?.name ?? "",
      title: mail.title,
      text: mail.text(details),
      reason: mailReason(mail, details),
      siteUrl: site,
      link: mail.link && { url: new URL(mail.link[0], site).toString(), label: mail.link[1] },
    }),
  });
  return true;
}

/**
 * Tells somebody by mail, once the answer is gone: a slow or broken mail
 * server never delays nor undoes what was done.
 */
export function notify(kind: string, userId: string, details?: Details, known?: Known): void {
  if (!MAILS[kind]) return;
  try {
    after(() => deliver(kind, userId, details, known).catch((error) => console.error(`[mail] ${kind} not sent:`, error)));
  } catch {
    // Outside a request there is nobody to answer: only the tests come here.
  }
}
