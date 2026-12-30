import { createHmac, timingSafeEqual } from "node:crypto";

/** Keeps the code of a link until the visitor signs up. */
export const INVITE_COOKIE = "invitation";
export const INVITE_COOKIE_SECONDS = 60 * 60 * 24 * 30;
/** Carries the code in the sign-in link of a new account: it may open on another device. */
export const INVITE_PARAM = "invitation";

/** A username, with a number when somebody already holds it. */
export function readCode(value: unknown): string | null {
  return typeof value === "string" && /^\w{3,32}$/.test(value.trim()) ? value.trim() : null;
}

function signature(code: string): string {
  const secret = process.env.BETTER_AUTH_SECRET;
  if (!secret) throw new Error("BETTER_AUTH_SECRET is not defined");
  return createHmac("sha256", secret).update(`invitation:${code}`).digest("hex");
}

export const signCode = (code: string) => `${code}.${signature(code)}`;

/** The code of a cookie that this server signed, or null. */
export function verifyCode(value: string | null | undefined): string | null {
  const [raw, received = ""] = value?.split(".") ?? [];
  const code = readCode(raw);
  if (!code) return null;
  const a = Buffer.from(signature(code));
  const b = Buffer.from(received);
  return a.length === b.length && timingSafeEqual(a, b) ? code : null;
}

/**
 * The code of a new account: the one of the form, else the one of the link
 * that was opened. Empty: the form was sent without anybody, on purpose.
 */
export const chosenCode = (typed: unknown, cookie: string | null | undefined): string | null =>
  typeof typed === "string" ? (readCode(typed) ?? "") : verifyCode(cookie);
