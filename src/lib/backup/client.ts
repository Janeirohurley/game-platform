import "server-only";

import { createHmac, timingSafeEqual } from "node:crypto";

import type { BackupState } from "./types";

/** Its message is written for the administrator. */
export class BackupError extends Error {}

const PROGRAM = process.env.BACKUP_URL ?? (process.env.NODE_ENV === "production" ? "http://backup:8090" : "http://localhost:8090");
export const AWAY = "Le programme de sauvegarde ne répond pas.";

function token(): string {
  const secret = process.env.REALTIME_TOKEN_SECRET;
  if (!secret || secret.length < 16) throw new BackupError(AWAY);
  return createHmac("sha256", secret).update("backup").digest("hex");
}

/** True for a request of the backup program. */
export function isBackup(request: Request): boolean {
  const [a, b] = [Buffer.from(request.headers.get("authorization") ?? ""), Buffer.from(`Bearer ${token()}`)];
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Speaks to the backup program (see /backup). Throws a BackupError when it refuses or stays silent. */
export async function callBackup(path: string, init: { method?: string; json?: unknown; body?: BodyInit; ms?: number } = {}): Promise<Response> {
  const response = await fetch(`${PROGRAM}${path}`, {
    method: init.method ?? "GET",
    headers: { Authorization: `Bearer ${token()}` },
    body: init.json === undefined ? init.body : JSON.stringify(init.json),
    cache: "no-store",
    signal: AbortSignal.timeout(init.ms ?? 10_000),
    // Needed by Node to send a file while it is read.
    ...(init.body && { duplex: "half" }),
  } as RequestInit).catch((error) => {
    console.error("[backup]", path, error);
    throw new BackupError(AWAY);
  });
  if (response.ok) return response;
  const { message } = (await response.json().catch(() => ({}))) as { message?: string };
  throw new BackupError(message ?? AWAY);
}

/** Null: the program is stopped, or not installed. */
export async function readBackup(ms?: number): Promise<BackupState | null> {
  return callBackup("/state", { ms })
    .then((response) => response.json() as Promise<BackupState>)
    .catch(() => null);
}
