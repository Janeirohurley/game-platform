"use server";

import { cookies, headers } from "next/headers";
import { z } from "zod";

import { getSeat } from "@/lib/admin/realtime-rooms";
import { auth } from "@/lib/auth";
import { sendDeleteAccountEmail } from "@/lib/email";
import { notify } from "@/lib/mails/notify";
import { getProfileByUserId } from "@/lib/profile/queries";
import {
  checkDeletion,
  confirmDeletion,
  createDeletionLink,
  dropDeletionLinks,
  readDeletionLink,
  REFUSALS,
} from "./deletion";
import { ACCOUNT_NOTICE, NOTICE_COOKIE } from "./notice";

export type AccountResult = { ok: true } | { ok: false; message: string };

const FAILED = "Ça n’a pas marché. Réessaie dans un moment.";
const no = (message: string): AccountResult => ({ ok: false, message });

/** Step 1, from the profile: nothing changes yet, a link goes to the address of the account. */
export async function askDeletionAction(username: string): Promise<AccountResult> {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return no("Tu n’es plus connecté. Reconnecte-toi.");
  const { id, email, name } = session.user;

  try {
    const tag = (await getProfileByUserId(id))?.username ?? name;
    if (z.string().max(64).parse(username).trim().toLowerCase() !== tag.toLowerCase()) {
      return no("Ce n’est pas ton pseudo.");
    }
    const refused = (await getSeat(id)) ? "seated" : await checkDeletion(id);
    if (refused) return no(REFUSALS[refused][0]);

    const token = await createDeletionLink(id);
    if (!token) return no("Un mail vient de partir. Attends une minute avant d’en demander un autre.");
    const url = new URL("/delete-account", process.env.BETTER_AUTH_URL ?? "http://localhost:3000");
    url.searchParams.set("token", token);
    try {
      await sendDeleteAccountEmail({ to: email, username: tag, url: url.toString() });
    } catch (error) {
      await dropDeletionLinks(id);
      throw error;
    }
    return { ok: true };
  } catch (error) {
    console.error("[account] ask:", error);
    return no(FAILED);
  }
}

/** Step 2, from the mail, on any device: the link says who it is. */
export async function confirmDeletionAction(token: string): Promise<AccountResult> {
  try {
    const secret = z.string().max(100).parse(token);
    const userId = await readDeletionLink(secret);
    if (userId && (await getSeat(userId))) return no(REFUSALS.seated[0]);
    const result = userId && (await confirmDeletion(secret));
    if (!result) return no("Ce lien ne marche plus. Demande-en un autre dans ton profil, onglet « Sécurité ».");
    if ("refused" in result) return no(REFUSALS[result.refused][0]);
    notify("account.delete", userId);
    (await cookies()).set(ACCOUNT_NOTICE, result.until.toISOString(), NOTICE_COOKIE);
    return { ok: true };
  } catch (error) {
    console.error("[account] confirm:", error);
    return no(FAILED);
  }
}
