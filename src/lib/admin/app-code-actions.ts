"use server";

import { cookies, headers } from "next/headers";

import { CodeError } from "@/lib/account/code-guard";
import { auth } from "@/lib/auth";
import { checkAdminCode, confirmAdminCode, DOOR_COOKIE, DOOR_SECONDS, openDoor, startAdminCode } from "./app-code";
import { writeAuditLog } from "./audit";

type Result<Value> = { ok: true; value: Value } | { ok: false; message: string };
type Session = NonNullable<Awaited<ReturnType<typeof auth.api.getSession>>>;

/** Not `requireAdminSession`: this is the door it sends to. */
async function run<Value>(work: (session: Session) => Promise<Value>): Promise<Result<Value>> {
  try {
    const session = await auth.api.getSession({ headers: await headers() });
    if (session?.user.role !== "admin") return { ok: false, message: "Ton compte n’est pas admin, ou tu n’es plus connecté." };
    return { ok: true, value: await work(session) };
  } catch (error) {
    if (error instanceof CodeError) return { ok: false, message: error.message };
    console.error("[admin-code]", error);
    return { ok: false, message: "Ça n’a pas marché. Réessaie." };
  }
}

async function enter(session: Session, confirmedAt: Date) {
  (await cookies()).set(DOOR_COOKIE, openDoor(session, confirmedAt), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.BETTER_AUTH_URL?.startsWith("https:") ?? false,
    path: "/",
    maxAge: DOOR_SECONDS,
  });
}

const text = (value: unknown, max: number) => (typeof value === "string" ? value.slice(0, max) : "");

export async function startAdminCodeAction(recovery?: string) {
  return run(({ user }) => startAdminCode(user.id, user.email, text(recovery, 40) || undefined));
}

export async function confirmAdminCodeAction(setup: string, digits: string) {
  return run(async (session) => {
    const { recovery, confirmedAt } = await confirmAdminCode(session.user.id, text(setup, 2_000), text(digits, 10).replace(/\s/g, ""));
    await writeAuditLog({ action: "admin_code.set", status: "ok", actor: session.user, target: { userId: session.user.id, email: session.user.email } });
    await enter(session, confirmedAt);
    return { recovery };
  });
}

export async function enterAdminAction(digits: string) {
  return run(async (session) => {
    await enter(session, await checkAdminCode(session.user.id, text(digits, 10).replace(/\s/g, "")));
  });
}
