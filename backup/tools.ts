/** Files and commands. */
import { createHash } from "node:crypto";
import { chmodSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export const DATA = process.env.BACKUP_DATA ?? "/data";
export const COPIES = join(DATA, "copies");
export const CONFS = join(DATA, "places");
const KEYS = join(DATA, "keys.txt");
const SSH_KEY = join(DATA, "ssh_key");

/** Its message is for the administrator. Any other error only goes to the logs. */
export class Refused extends Error {}

type Input = Blob | ReadableStream<Uint8Array>;
interface Options {
  input?: Input | string;
  env?: Record<string, string>;
  /** Stopped after this long. */
  ms?: number;
}

export function start(command: string[], { input, env, ms = 60_000 }: Options = {}) {
  const child = Bun.spawn(command, {
    stdin: typeof input === "string" ? new Blob([input]) : (input ?? "ignore"),
    stdout: "pipe",
    stderr: "pipe",
    env: { ...process.env, TZ: "UTC", ...env },
    timeout: ms,
  });
  const problem = new Response(child.stderr).text();
  const end = async () => {
    if ((await child.exited) !== 0) throw new Error(`${command[0]}: ${(await problem).trim().slice(-1500) || `stopped (${child.signalCode ?? child.exitCode})`}`);
  };
  return { out: child.stdout, end };
}

/** What the command writes. Throws with its complaint when it fails. */
export async function run(command: string[], options?: Options): Promise<string> {
  const { out, end } = start(command, options);
  const text = await new Response(out).text();
  await end();
  return text;
}

export function readJson<T>(name: string, empty: T): T {
  const path = join(DATA, name);
  return existsSync(path) ? { ...empty, ...JSON.parse(readFileSync(path, "utf8")) } : empty;
}

/** Whole or not at all: a cut in the middle keeps the old file. */
export function writeSafe(path: string, text: string) {
  writeFileSync(`${path}.new`, text, { mode: 0o600 });
  renameSync(`${path}.new`, path);
}
export const writeJson = (name: string, value: unknown) => writeSafe(join(DATA, name), JSON.stringify(value, null, 1));

// ---------------------------------------------------------------------------
// The key of the copies. The first line closes the new ones; all of them open.
// ---------------------------------------------------------------------------

const publicOf = async (secret: string) => (await run(["age-keygen", "-y"], { input: `${secret}\n` })).trim();
const markOf = (open: string) => createHash("sha256").update(open).digest("hex").slice(0, 8);

let keys: { secret: string; open: string; mark: string }[] = [];
const loadKeys = async () => {
  const secrets = readFileSync(KEYS, "utf8").split("\n").filter(Boolean);
  keys = await Promise.all(secrets.map(async (secret) => ({ secret, ...(await publicOf(secret).then((open) => ({ open, mark: markOf(open) }))) })));
};

export async function prepare() {
  for (const folder of [DATA, COPIES, CONFS]) mkdirSync(folder, { recursive: true, mode: 0o700 });
  if (!existsSync(KEYS)) {
    const secret = (await run(["age-keygen"])).split("\n").find((line) => line.startsWith("AGE-SECRET-KEY-"));
    if (!secret) throw new Error("age-keygen gave no key");
    writeSafe(KEYS, `${secret}\n`);
  }
  await loadKeys();
  if (!existsSync(SSH_KEY)) await run(["ssh-keygen", "-q", "-t", "ed25519", "-N", "", "-C", "game-arena-sauvegardes", "-f", SSH_KEY]);
  chmodSync(SSH_KEY, 0o600);
}

export const mark = () => keys[0].mark;
export const secretKey = () => keys[0].secret;
/** A copy we can open. */
export const isOurs = (theirs: string) => keys.some((key) => key.mark === theirs);

/** The key of another site, or of this one before its server was lost. */
export async function addKey(typed: string) {
  const secret = typed.split("\n").map((line) => line.trim()).find((line) => /^AGE-SECRET-KEY-1[0-9A-Z]+$/.test(line));
  const open = secret && (await publicOf(secret).catch(() => null));
  if (!secret || !open) throw new Refused("Ce n’est pas une clé de sauvegarde. Elle commence par AGE-SECRET-KEY-1.");
  if (keys.some((key) => key.secret === secret)) throw new Refused("Cette clé est déjà là.");
  writeSafe(KEYS, `${[...keys.map((key) => key.secret), secret].join("\n")}\n`);
  await loadKeys();
}

export const close = (input: Input, to: string, ms: number) => run(["age", "-e", "-r", keys[0].open, "-o", to], { input, ms });
export const readWhole = (path: string, ms: number) => run(["age", "-d", "-i", KEYS, "-o", "/dev/null", path], { ms });
export const open = (path: string, ms: number) => start(["age", "-d", "-i", KEYS, path], { ms });

export const sshPublicKey = () => readFileSync(`${SSH_KEY}.pub`, "utf8").trim();
export const sshKeyFile = SSH_KEY;
