/** Copies the database, and puts a copy in its place. */
import { createHash } from "node:crypto";
import { readFileSync, renameSync, rmSync, statSync } from "node:fs";
import { join } from "node:path";

import type { CopyKind, Losses } from "../src/lib/backup/types";
import { nameOf } from "./plan";
import { close, COPIES, mark, open, readWhole, Refused, run, start } from "./tools";

const LONG = 30 * 60_000;
const url = new URL(process.env.DATABASE_URL ?? "postgresql://missing");
export const BASE = decodeURIComponent(url.pathname.slice(1));
/** Being prepared, then the one which was there before. */
const NEXT = `${BASE}_retour`;
const BEFORE = `${BASE}_avant`;
// The names go between quotes in the orders below.
if (!/^[a-z0-9_]{1,50}$/i.test(BASE)) throw new Error("DATABASE_URL: this name of database is not supported");

const env = {
  PGHOST: url.hostname,
  PGPORT: url.port || "5432",
  PGUSER: decodeURIComponent(url.username),
  PGPASSWORD: decodeURIComponent(url.password),
  PGCONNECT_TIMEOUT: "10",
};

const sql = async (base: string, order: string, ...more: string[]) =>
  (await run(["psql", "-X", "-A", "-t", "-q", "-v", "ON_ERROR_STOP=1", "-d", base, ...more, "-f", "-"], { env, ms: LONG, input: order })).trim();
/** Orders about the databases themselves. */
const server = (order: string) => sql("postgres", order);
const exists = async (base: string) => (await server(`select 1 from pg_database where datname = '${base}'`)) === "1";
const has = async (base: string, table: string) => (await sql(base, `select to_regclass('${table}') is not null`)) === "t";

/** Writes a closed copy next to the others, and reads it again before it counts. */
export async function copyBase(kind: CopyKind): Promise<string> {
  const at = new Date();
  const name = nameOf(mark(), at, kind);
  const path = join(COPIES, name);
  try {
    const dump = start(["pg_dump", "-Fc", "--no-owner", "--no-acl", "-d", BASE], { env, ms: LONG });
    await Promise.all([close(dump.out, `${path}.partial`, LONG), dump.end()]);
    await dateInside(`${path}.partial`);
    renameSync(`${path}.partial`, path);
    return name;
  } finally {
    rmSync(`${path}.partial`, { force: true });
  }
}

/** Opens a copy to its last byte, then reads its table of contents. Throws when it is not one of ours, or damaged. */
export async function dateInside(path: string): Promise<Date> {
  await readWhole(path, LONG).catch(() => {
    throw new Refused("Aucune de tes clés n’ouvre ce fichier, ou il est abîmé.");
  });
  const file = open(path, LONG);
  // The list stands at the start: pg_restore stops there, and the rest is not read.
  file.end().catch(() => {});
  const list = await run(["pg_restore", "--list"], { input: file.out, ms: LONG }).catch(() => "");
  const [, date] = /Archive created at (\d{4}-\d\d-\d\d \d\d:\d\d:\d\d)/.exec(list) ?? [];
  if (!date) throw new Refused("Ce fichier n’est pas une copie de la base.");
  return new Date(`${date.replace(" ", "T")}Z`);
}

export const sizeOf = (name: string) => statSync(join(COPIES, name)).size;

/** What happened since this moment, and would be lost. */
export async function lossesSince(at: Date): Promise<Losses> {
  const since = `'${at.toISOString().replace("Z", "")}'::timestamp`;
  return JSON.parse(
    await sql(
      BASE,
      `select json_build_object(
        'movements', (select count(*) from wallet_transactions where created_at > ${since}),
        'accounts', (select count(*) from "user" where created_at > ${since} and not is_bot),
        'matches', (select count(*) from game_matches where played_at > ${since}),
        'deposits', (select count(*) from deposit_requests where status = 'received' and decided_at > ${since}),
        'exclusions', (select count(*) from exclusions where created_at > ${since} and lifted_at is null),
        'playing', (select count(*) from match_stakes where status = 'playing'),
        'paid', (select coalesce(json_agg(json_build_object('who', coalesce(p.username, u.name), 'points', w.amount_minor, 'at', w.paid_at || 'Z') order by w.paid_at), '[]')
                 from withdrawal_requests w join "user" u on u.id = w.user_id left join profiles p on p.user_id = u.id where w.paid_at > ${since}))`,
    ),
  );
}

/** An older copy gets the changes of structure made since. */
async function updateStructure(base: string, folder = process.env.BACKUP_MIGRATIONS ?? join(import.meta.dir, "../drizzle")) {
  const { entries } = JSON.parse(readFileSync(join(folder, "meta/_journal.json"), "utf8")) as { entries: { when: number; tag: string }[] };
  const done = Number(await sql(base, "select coalesce(max(created_at), 0) from drizzle.__drizzle_migrations"));
  if (done > entries.at(-1)!.when) throw new Refused("Cette copie vient d’une version plus récente du site. Mets d’abord le site à jour.");
  for (const { when, tag } of entries.filter((entry) => entry.when > done)) {
    const text = readFileSync(join(folder, `${tag}.sql`), "utf8");
    const hash = createHash("sha256").update(text).digest("hex");
    await sql(base, `${text}\n;insert into drizzle.__drizzle_migrations (hash, created_at) values ('${hash}', ${when});`, "--single-transaction");
  }
}

async function check(base: string) {
  const [people, total] = (await sql(base, `select (select count(*) from "user"), (select coalesce(sum(amount_minor), 0) from ledger_entries)`)).split("|");
  if (Number(people) === 0) throw new Refused("Cette copie n’a aucun compte.");
  if (total !== "0") throw new Refused("Les points de cette copie ne sont pas justes.");
}

/** What must not go back in time: the blocked addresses, the tables open now, and nobody stays signed in. */
async function keepNow(base: string) {
  const move = async (table: string, order: string) => {
    if (!(await has(BASE, table)) || !(await has(base, table))) return;
    const rows = await run(["psql", "-X", "-q", "-d", BASE, "-c", `copy ${table} to stdout`], { env, ms: LONG });
    // The rows come after the order, on the same entry.
    await sql(base, `create temp table carried (like ${table});\ncopy carried from stdin;\n${rows}\\.\n${order}`, "--single-transaction");
  };
  await move("blocked_addresses", "insert into blocked_addresses select * from carried where user_id in (select id from \"user\") on conflict do nothing;");
  await move("game_room_snapshots", "delete from game_room_snapshots; insert into game_room_snapshots select * from carried;");
  await sql(base, `delete from session; delete from verification;`);
}

const erased = async () => (await sql(BASE, `select id from "user" where deleted_at is not null`)).split("\n").filter(Boolean);

/** Both names change together, or none. The site only waits a moment. */
async function exchange(next: string, before: string) {
  await server(`alter database "${BASE}" allow_connections false`);
  try {
    await server(`select pg_terminate_backend(pid, 5000) from pg_stat_activity where datname in ('${BASE}', '${next}') and pid <> pg_backend_pid();
      begin; alter database "${BASE}" rename to "${before}"; alter database "${next}" rename to "${BASE}"; commit;`);
  } catch (error) {
    await server(`alter database "${BASE}" allow_connections true`);
    throw error;
  }
}

export const forgetBefore = () => server(`drop database if exists "${BEFORE}" with (force)`);
export const canUndo = () => exists(BEFORE);

/** Prepares the copy apart, checks it, then puts it in place. Gives the accounts to erase again. */
export async function restoreBase(path: string, step: (text: string) => void): Promise<string[]> {
  step("On prépare la copie à part");
  await server(`drop database if exists "${NEXT}" with (force)`);
  await server(`create database "${NEXT}" template template0 encoding 'UTF8' lc_collate 'C' lc_ctype 'C'`);
  try {
    const file = open(path, LONG);
    await Promise.all([
      run(["pg_restore", "--no-owner", "--no-acl", "--exit-on-error", "-d", NEXT], { input: file.out, env, ms: LONG }),
      file.end(),
    ]);
    step("On la met à jour et on la vérifie");
    await updateStructure(NEXT);
    await check(NEXT);
    await keepNow(NEXT);
    const again = await erased();
    step("On échange les deux versions");
    await forgetBefore();
    await exchange(NEXT, BEFORE);
    return again;
  } catch (error) {
    await server(`drop database if exists "${NEXT}" with (force)`).catch(() => {});
    throw error;
  }
}

/** The state before the last return comes back; the other one stays in the copies only. */
export async function undoRestore(step: (text: string) => void): Promise<string[]> {
  if (!(await canUndo())) throw new Refused("L’état d’avant n’est plus là.");
  step("On vérifie l’état d’avant");
  await server(`alter database "${BEFORE}" allow_connections true`);
  await check(BEFORE);
  await keepNow(BEFORE);
  const again = await erased();
  step("On échange les deux versions");
  await server(`drop database if exists "${NEXT}" with (force)`);
  await exchange(BEFORE, NEXT);
  await server(`drop database if exists "${NEXT}" with (force)`);
  return again;
}

/** Cut in the middle of an exchange: the site must open again. */
export const reopen = async () => {
  if (await exists(BASE)) await server(`alter database "${BASE}" allow_connections true`);
};
