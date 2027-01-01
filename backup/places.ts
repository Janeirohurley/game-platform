/** The other places, all spoken to with rclone. One file of settings for each: a place forgotten leaves nothing behind. */
import { createHash } from "node:crypto";
import { rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import type { NewPlace, PlaceKind } from "../src/lib/backup/types";
import { tooOld } from "./plan";
import { CONFS, COPIES, Refused, run, sshKeyFile, writeSafe } from "./tools";

const MINUTE = 60_000;
const confOf = (id: string) => join(CONFS, `${id}.conf`);

const rclone = (id: string, args: string[], ms = MINUTE) =>
  run(["rclone", "--config", confOf(id), "--contimeout", "15s", "--timeout", "60s", "--retries", "1", "--low-level-retries", "2", ...args], { ms });

/** What the administrator reads when a place refuses. */
export function reasonOf(error: unknown): string {
  if (error instanceof Refused) return error.message;
  const text = String(error);
  if (/key mismatch|knownhosts/i.test(text)) return "Ce serveur a changé d’identité. Vérifie-le, puis ajoute-le de nouveau.";
  if (/quota|insufficient storage|no space|storageQuotaExceeded|disk full/i.test(text)) return "Il n’y a plus de place.";
  if (/unauthori[sz]ed|forbidden|denied|unable to authenticate|invalid_grant|InvalidAccessKeyId|SignatureDoesNotMatch|\b40[13]\b/i.test(text)) return "L’accès est refusé. Vérifie les clés ou l’autorisation.";
  if (/no such host|connection refused|timed? ?out|unreachable|deadline|dial tcp|stopped \(/i.test(text)) return "Pas de réponse. On essaie encore toutes les 5 minutes.";
  if (/NoSuchBucket|bucket.*not (found|exist)/i.test(text)) return "Ce compartiment n’existe pas.";
  return "Une erreur est arrivée là-bas.";
}

export async function list(id: string, root: string): Promise<{ name: string; size: number }[]> {
  const text = await rclone(id, ["lsjson", "--files-only", "--no-modtime", "--no-mimetype", root]).catch((error) => {
    // Nothing was ever sent: the folder comes with the first copy.
    if (/directory not found/i.test(String(error))) return "[]";
    throw error;
  });
  return (JSON.parse(text) as { Name: string; Size: number }[]).map(({ Name, Size }) => ({ name: Name, size: Size }));
}

export const send = (id: string, root: string, name: string) => rclone(id, ["copyto", join(COPIES, name), `${root}/${name}`], 30 * MINUTE);
export const fetchCopy = (id: string, root: string, name: string) => rclone(id, ["copyto", `${root}/${name}`, join(COPIES, name)], 30 * MINUTE);

/** Sends what is missing and removes what is too old. `ours`: false for a file of somebody else. */
export async function follow(id: string, root: string, here: { name: string; size: number }[], keep: Parameters<typeof tooOld>[1], ours: (name: string) => boolean) {
  const there = new Map((await list(id, root)).filter(({ name }) => ours(name)).map(({ name, size }) => [name, size]));
  const old = tooOld([...new Set([...there.keys(), ...here.map(({ name }) => name)])], keep, new Date());
  for (const { name, size } of here) {
    // Another size: the last sending was cut.
    if (there.get(name) === size || old.includes(name)) continue;
    await send(id, root, name);
    there.set(name, size);
  }
  for (const name of old.filter((one) => there.has(one))) {
    await rclone(id, ["deletefile", `${root}/${name}`]);
    there.delete(name);
  }
  return [...there].map(([name, size]) => ({ name, size }));
}

// ---------------------------------------------------------------------------
// A new place
// ---------------------------------------------------------------------------

const line = (value: string) => {
  // One value on one line: nothing typed can become another setting.
  if (/[\u0000-\u001f\u007f]/.test(value)) throw new Refused("Un caractère ne va pas.");
  return value.trim();
};
const HOST = /^[a-z0-9]([a-z0-9.:-]*[a-z0-9])?$/i;

/** Who answers there: the administrator compares it before we trust it. */
export async function hostKeyOf(host: string, port: number): Promise<{ hostKey: string; print: string }> {
  if (!HOST.test(host) || !Number.isInteger(port) || port < 1 || port > 65_535) throw new Refused("Cette adresse ne va pas.");
  const found = (await run(["ssh-keyscan", "-T", "10", "-p", String(port), "-t", "ed25519,ecdsa,rsa", host], { ms: 30_000 }).catch(() => "")).split("\n").filter((one) => one && !one.startsWith("#"));
  const hostKey = ["ssh-ed25519", "ecdsa-", "ssh-rsa"].flatMap((kind) => found.filter((one) => one.split(" ")[1]?.startsWith(kind)))[0];
  if (!hostKey) throw new Refused("Ce serveur ne répond pas. Vérifie l’adresse et le port.");
  const print = createHash("sha256").update(Buffer.from(hostKey.split(" ")[2], "base64")).digest("base64").replace(/=+$/, "");
  return { hostKey, print: `SHA256:${print}` };
}

async function confFor(id: string, place: NewPlace): Promise<Record<string, string>> {
  switch (place.kind) {
    case "sftp": {
      const { hostKey } = await hostKeyOf(place.host, place.port);
      if (hostKey !== place.hostKey) throw new Refused("Ce serveur a changé d’identité. Recommence.");
      writeFileSync(join(CONFS, `${id}.known`), `${hostKey}\n`, { mode: 0o600 });
      return {
        type: "sftp",
        host: place.host,
        port: String(place.port),
        user: place.user,
        key_file: sshKeyFile,
        known_hosts_file: join(CONFS, `${id}.known`),
        host_key_algorithms: hostKey.split(" ")[1] === "ssh-rsa" ? "rsa-sha2-512 rsa-sha2-256" : hostKey.split(" ")[1],
        shell_type: "none",
        disable_hashcheck: "true",
        set_modtime: "false",
      };
    }
    case "s3":
      return { type: "s3", provider: "Other", endpoint: place.endpoint, region: place.region, access_key_id: place.accessKey, secret_access_key: place.secretKey, no_check_bucket: "true" };
    case "webdav":
      return { type: "webdav", url: place.url, vendor: /\/remote\.php\//.test(place.url) ? "nextcloud" : "other", user: place.user, pass: (await run(["rclone", "obscure", "-"], { input: place.password })).trim() };
    default: {
      const { token, id: client, secret } = await finishSignIn(place.kind, place.answer);
      const own: Record<string, string> = client ? { client_id: client, client_secret: secret } : {};
      if (place.kind === "drive") return { type: "drive", scope: "drive.file", token, ...own };
      if (place.kind === "dropbox") return { type: "dropbox", token, ...own };
      const answer = await fetch("https://graph.microsoft.com/v1.0/me/drive", { headers: { Authorization: `Bearer ${JSON.parse(token).access_token}` }, signal: AbortSignal.timeout(20_000) });
      const drive = (await answer.json()) as { id?: string; driveType?: string };
      if (!drive.id || !drive.driveType) throw new Error(`onedrive: no drive (${answer.status})`);
      return { type: "onedrive", token, drive_id: drive.id, drive_type: drive.driveType, ...own };
    }
  }
}

/** Where the copies go, for rclone. */
export function rootOf(place: NewPlace): string {
  const folder = line(place.folder).replace(/\/+$/, "");
  if (!folder.replace(/^\/+/, "") || folder.split("/").includes("..")) throw new Refused("Choisis un dossier.");
  return place.kind === "s3" ? `d:${line(place.bucket)}/${folder.replace(/^\/+/, "")}` : `d:${folder}`;
}

/** Writes, reads and removes a small file: only a place which works is kept. */
export async function connect(id: string, place: NewPlace): Promise<string> {
  const root = rootOf(place);
  try {
    const conf = await confFor(id, place);
    writeSafe(confOf(id), `[d]\n${Object.entries(conf).map(([name, value]) => `${name} = ${line(value)}`).join("\n")}\n`);
    const test = `${root}/essai-${id}.txt`;
    const small = join(CONFS, `${id}.txt`);
    writeFileSync(small, id);
    try {
      await rclone(id, ["copyto", small, test]);
      if ((await rclone(id, ["cat", test])) !== id) throw new Error("the small file came back different");
      await rclone(id, ["deletefile", test]);
    } finally {
      rmSync(small, { force: true });
    }
    return root;
  } catch (error) {
    forget(id);
    throw error;
  }
}

export function forget(id: string) {
  for (const end of ["conf", "known"]) rmSync(join(CONFS, `${id}.${end}`), { force: true });
}

// ---------------------------------------------------------------------------
// Google, Microsoft and Dropbox: rclone waits for their answer on its own
// machine (127.0.0.1). The browser of the administrator cannot reach it, so
// they copy the address of the page which does not open.
// ---------------------------------------------------------------------------

const DOOR = "http://127.0.0.1:53682/";
type Cloud = Extract<PlaceKind, "drive" | "onedrive" | "dropbox">;
let waiting: { kind: Cloud; id: string; secret: string; result: Promise<string>; stop: AbortController } | null = null;

export async function startSignIn(kind: Cloud, id = "", secret = "", more: Record<string, string> = {}): Promise<string> {
  waiting?.stop.abort();
  const options = { ...(kind === "drive" && { scope: "drive.file" }), ...(id && { client_id: id, client_secret: secret }), ...more };
  const blob = Buffer.from(JSON.stringify(options)).toString("base64").replace(/=+$/, "");
  const child = Bun.spawn(["rclone", "--config", "/dev/null", "authorize", kind, blob, "--auth-no-open-browser"], { stdout: "pipe", stderr: "pipe", timeout: 15 * MINUTE });
  const stop = new AbortController();
  stop.signal.addEventListener("abort", () => child.kill());
  const result = new Response(child.stdout).text();
  waiting = { kind, id, secret, result, stop };

  // The link is said on the other output, which must be read until the end.
  let said = "";
  const link = new Promise<string>((found, failed) => {
    void (async () => {
      for await (const part of child.stderr as unknown as AsyncIterable<Uint8Array>) {
        said += new TextDecoder().decode(part);
        const [, state] = /127\.0\.0\.1:53682\/auth\?state=([\w-]+)/.exec(said) ?? [];
        if (state) found(`${DOOR}auth?state=${state}`);
      }
      failed(new Error(`rclone authorize: ${said.slice(-500)}`));
    })();
  });
  const answer = await fetch(await link, { redirect: "manual", signal: AbortSignal.timeout(10_000) });
  const to = answer.headers.get("location");
  if (!to) throw new Error("rclone authorize gave no link");
  return to;
}

async function finishSignIn(kind: Cloud, answer: string) {
  const mine = waiting;
  if (!mine || mine.kind !== kind) throw new Refused("Ce lien n’est plus valable. Ouvre-en un autre.");
  const typed = URL.canParse(answer.trim()) ? new URL(answer.trim()).searchParams : null;
  if (!typed?.get("code") || !typed.get("state")) throw new Refused("Copie toute l’adresse de la page qui ne s’ouvre pas. Elle commence par http://127.0.0.1:53682.");
  waiting = null;
  try {
    // Only these two, and always to our own door.
    await fetch(`${DOOR}?${new URLSearchParams({ state: typed.get("state")!, code: typed.get("code")! })}`, { signal: AbortSignal.timeout(30_000) });
    const text = await Promise.race([mine.result, Bun.sleep(30_000).then(() => "")]);
    const said = /--->\s*(\S[\s\S]*?)\s*<---/.exec(text)?.[1] ?? "";
    const open = said.startsWith("{") ? said : Buffer.from(said, "base64").toString();
    const found = open.startsWith("{") ? JSON.parse(open) : {};
    const token = found.access_token ? open : found.token;
    if (typeof token !== "string") throw new Refused("L’autorisation n’a pas marché. Ouvre un autre lien.");
    return { token: JSON.stringify(JSON.parse(token)), id: mine.id, secret: mine.secret };
  } finally {
    mine.stop.abort();
  }
}
