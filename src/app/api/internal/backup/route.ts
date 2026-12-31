/** POST /api/internal/backup — what the backup program cannot do alone: the mails, the journal, and the accounts to erase again. */

import { NextResponse } from "next/server";
import { and, eq, isNull } from "drizzle-orm";
import { z } from "zod";

import { AccountNews } from "@/emails/account-news";
import { eraseAgain } from "@/lib/account/deletion";
import { writeAuditLog } from "@/lib/admin/audit";
import { isBackup } from "@/lib/backup/client";
import { db } from "@/lib/db";
import { user } from "@/lib/db/schema/auth";
import { sendEmail } from "@/lib/email";
import { isNowhere } from "@/lib/mails/notify";

const eventSchema = z.union([
  z.object({ mail: z.object({ title: z.string(), text: z.string(), reason: z.string().optional() }) }),
  z.object({ erase: z.array(z.string()) }),
  z.object({ done: z.object({ kind: z.enum(["restore", "undo"]), copy: z.string().nullable(), actor: z.object({ id: z.string(), email: z.string() }) }) }),
]);

async function mailAdmins({ title, text, reason }: { title: string; text: string; reason?: string }) {
  const admins = await db.select({ email: user.email, name: user.name }).from(user).where(and(eq(user.role, "admin"), isNull(user.deletedAt)));
  const siteUrl = process.env.BETTER_AUTH_URL ?? "http://localhost:3000";
  for (const { email, name } of admins.filter((admin) => !isNowhere(admin.email))) {
    await sendEmail({
      to: email,
      subject: `${title} · Game Arena`,
      react: AccountNews({
        username: name,
        title,
        text,
        reason: reason ?? null,
        siteUrl,
        link: { url: new URL("/admin/sauvegardes", siteUrl).toString(), label: "Ouvrir les sauvegardes" },
      }),
      // One address which refuses must not send the same mail again to the others.
    }).catch((error) => console.error("[backup] mail not sent:", error));
  }
}

export async function POST(request: Request) {
  if (!isBackup(request)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const event = eventSchema.parse(await request.json());
  if ("erase" in event) return NextResponse.json({ left: await eraseAgain(event.erase) });
  if ("mail" in event) await mailAdmins(event.mail);
  else {
    const { kind, copy, actor } = event.done;
    await writeAuditLog({ action: `backup.${kind}`, status: "ok", actor, details: { copy } });
    await mailAdmins({
      title: kind === "undo" ? "Le retour en arrière est annulé" : "Le site est revenu en arrière",
      text: `${kind === "undo" ? "L’état d’avant est de nouveau en place." : "Une ancienne copie de la base est en place."} Tout le monde doit se reconnecter. C’est ${actor.email} qui l’a demandé.`,
    });
  }
  return NextResponse.json({});
}
