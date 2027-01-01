"use server";

import { headers } from "next/headers";
import { z } from "zod";

import { secretSchema } from "@/lib/agents/validation";
import { auth } from "@/lib/auth";
import { sendSecretCodeEmail } from "@/lib/email";
import { notify } from "@/lib/mails/notify";
import { getProfileByUserId } from "@/lib/profile/queries";
import { RateLimiter } from "@/lib/wallet/rate-limit";
import type { AccountResult } from "./actions";
import { CodeError } from "./code-guard";
import { chooseSecretCode, createSecretCodeLink, hasSecretCode } from "./secret-code";

const choices = new RateLimiter({ windowMs: 60_000, max: 10 });
const mails = new RateLimiter({ windowMs: 60_000, max: 1 });

const no = (message: string) => ({ ok: false as const, message });

async function run(work: (person: { id: string; name: string; email: string }) => Promise<void>): Promise<AccountResult> {
  try {
    const session = await auth.api.getSession({ headers: await headers() });
    if (!session) return no("Tu n’es plus connecté. Reconnecte-toi.");
    await work(session.user);
    return { ok: true };
  } catch (error) {
    if (error instanceof CodeError) return no(error.message);
    if (error instanceof z.ZodError) return no("Le code a 6 chiffres.");
    console.error("[secret-code]", error);
    return no("Ça n’a pas marché. Réessaie dans un moment.");
  }
}

/** Null: nobody is signed in any more. */
export async function hasSecretCodeAction(): Promise<boolean | null> {
  const session = await auth.api.getSession({ headers: await headers() });
  return session && hasSecretCode(session.user.id);
}

export async function chooseSecretCodeAction(input: { code: string; old?: string; link?: string }): Promise<AccountResult> {
  return run(async ({ id }) => {
    if (!choices.consume(id).allowed) throw new CodeError("Trop de demandes. Attends un peu, puis réessaie.");
    const { code, old, link } = z.object({ code: secretSchema, old: secretSchema.optional(), link: z.string().max(200).optional() }).parse(input);
    await chooseSecretCode(id, code, { old, link });
    notify("code.change", id);
  });
}

/** « Code oublié »: only the mailbox of the account gives another one. */
export async function forgotSecretCodeAction(): Promise<AccountResult> {
  return run(async ({ id, name, email }) => {
    const link = await createSecretCodeLink(id);
    if (!link) throw new CodeError("Tu n’as pas encore de code secret.");
    if (!mails.consume(id).allowed) throw new CodeError("Un mail vient de partir. Attends une minute avant d’en demander un autre.");
    const url = new URL("/code-secret", process.env.BETTER_AUTH_URL ?? "http://localhost:3000");
    url.searchParams.set("lien", link);
    await sendSecretCodeEmail({ to: email, username: (await getProfileByUserId(id))?.username ?? name, url: url.toString() });
  });
}
