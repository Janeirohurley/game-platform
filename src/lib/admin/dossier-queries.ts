import "server-only";

import { and, count as rowCount, desc, eq, gt, inArray, isNull, ne, or, sql, type SQL } from "drizzle-orm";

import { db } from "@/lib/db";
import { accountEvents, adminNotes, connections, exclusions } from "@/lib/db/schema/account-file";
import { agentOperations, agents } from "@/lib/db/schema/agents";
import { session, user } from "@/lib/db/schema/auth";
import { cashEntries } from "@/lib/db/schema/cash";
import { matchStakeHolds, matchStakes } from "@/lib/db/schema/match-stakes";
import { withdrawalRequests } from "@/lib/db/schema/points";
import { gameMatches, gameStats, profiles } from "@/lib/db/schema/profiles";
import { referrals } from "@/lib/db/schema/referrals";
import { reports } from "@/lib/db/schema/reports";
import { wallets } from "@/lib/db/schema/wallet";
import { GAMES, gameName } from "@/lib/games/registry";
import { deviceOf, realAddress } from "@/lib/profile/device";
import { REPORT_REASONS } from "@/lib/reports/reasons";
import { gameLabel } from "@/components/admin/ui";
import { statusOf, wide } from "@/components/wallet/wallet-shared";
import { SITE_ACCOUNT, WITHDRAWALS_ACCOUNT } from "@/lib/wallet/ledger";
import { formatMoney } from "@/lib/wallet/money";
import { POINTS_CURRENCY } from "@/lib/wallet/points-types";
import { getWalletSettings } from "@/lib/wallet/settings";
import {
  CATS,
  MATCH_CATS,
  readPeriod,
  relationsOf,
  signalsOf,
  sumCats,
  thin,
  TITLES,
  type Cat,
  type DossierPeriod,
  type PeriodFigures,
  type Relation,
  type SettledMatch,
  type Signal,
  type Totals,
} from "./dossier";
import { KNOWN_PLACE } from "./paid-queries";
import { listAuditLog, readMatches } from "./queries";

/** The raw reads give milliseconds: their timestamps have no zone. */
const ms = (column: SQL) => sql`(extract(epoch from ${column}) * 1000)::float8`;
const utc = (date: Date) => sql`${date.toISOString()}::timestamp`;
const inside = (values: readonly string[]) =>
  values.length ? sql`(${sql.join(values.map((value) => sql`${value}`), sql`, `)})` : sql`(null)`;
const like = (text: string) => `%${text.replace(/[\\%_]/g, "\\$&")}%`;
const read = async <Row extends object>(query: SQL): Promise<Row[]> => [...(await db.execute(query))] as Row[];

export const NAME = sql<string>`coalesce(${profiles.username}, ${user.name})`;

// ---------------------------------------------------------------------------
// The account
// ---------------------------------------------------------------------------

export async function getAccount(userId: string) {
  const [row] = await db
    .select({ user, profile: profiles, wallet: wallets, exclusion: exclusions, agent: { status: agents.status, code: agents.code } })
    .from(user)
    .leftJoin(profiles, eq(profiles.userId, user.id))
    .leftJoin(wallets, and(eq(wallets.userId, user.id), eq(wallets.currency, POINTS_CURRENCY)))
    .leftJoin(exclusions, and(eq(exclusions.userId, user.id), isNull(exclusions.liftedAt)))
    .leftJoin(agents, eq(agents.userId, user.id))
    .where(eq(user.id, userId))
    .limit(1);
  return row ? { ...row, name: row.profile?.username ?? row.user.name } : null;
}
export type DossierAccount = NonNullable<Awaited<ReturnType<typeof getAccount>>>;

export async function accountOfTag(tag: string): Promise<string | null> {
  const [row] = await db.select({ id: profiles.userId }).from(profiles).where(eq(profiles.username, tag));
  return row?.id ?? null;
}

export interface Person {
  id: string;
  name: string;
  image: string | null;
  isBot: boolean;
  createdAt: Date;
  gone: boolean;
}

export async function peopleOf(ids: string[]): Promise<Map<string, Person>> {
  const wanted = [...new Set(ids)];
  if (!wanted.length) return new Map();
  const rows = await db
    .select({ id: user.id, name: NAME, image: user.image, isBot: user.isBot, createdAt: user.createdAt, deletedAt: user.deletedAt })
    .from(user)
    .leftJoin(profiles, eq(profiles.userId, user.id))
    .where(inArray(user.id, wanted));
  return new Map(rows.map(({ deletedAt, ...row }) => [row.id, { ...row, gone: deletedAt !== null }]));
}

/** The matches being played or prepared, with an entry inside. */
export async function getLiveStakes(userId: string) {
  return db
    .select({
      id: matchStakes.id,
      gameId: matchStakes.gameId,
      entry: matchStakeHolds.amountMinor,
      playing: sql<boolean>`${matchStakes.status} = 'playing'`,
      number: MATCH_NUMBER,
      players: sql<number>`(select count(*) from match_stake_holds h where h.match_stake_id = "match_stakes"."id" and h.status = 'held')::int`,
    })
    .from(matchStakeHolds)
    .innerJoin(matchStakes, eq(matchStakes.id, matchStakeHolds.matchStakeId))
    .where(and(eq(matchStakeHolds.userId, userId), eq(matchStakeHolds.status, "held"), inArray(matchStakes.status, ["open", "playing"])))
    .orderBy(matchStakes.createdAt);
}
export type LiveStake = Awaited<ReturnType<typeof getLiveStakes>>[number];

/** Its rank among the paid matches: no number is stored. */
const MATCH_NUMBER = sql<number>`(
  select count(*) from match_stakes n
  where n.return_seconds is not null and (n.created_at, n.id) <= ("match_stakes"."created_at", "match_stakes"."id")
)::int`;

/** Withdrawals which wait for an answer or for the money, the first asked first. */
export const getWaitingWithdrawals = (userId: string) =>
  db
    .select()
    .from(withdrawalRequests)
    .where(and(eq(withdrawalRequests.userId, userId), inArray(withdrawalRequests.status, ["pending", "approved"])))
    .orderBy(withdrawalRequests.createdAt);

const openSessions = (userId: string) => and(eq(session.userId, userId), gt(session.expiresAt, new Date()), isNull(session.impersonatedBy));

/** What the top of the page and the windows need, whatever the tab. */
export async function getSituation({ user: { id }, wallet }: DossierAccount) {
  const [live, waiting, sessions, last, settings, [ledger]] = await Promise.all([
    getLiveStakes(id),
    getWaitingWithdrawals(id),
    db.$count(session, openSessions(id)),
    // A paid match counts from its start, over or not.
    read<{ at: number | null }>(sql`
      select ${ms(sql`greatest(
        (select max(played_at) from game_matches where user_id = ${id}),
        (select max(s.started_at) from match_stakes s join match_stake_holds h on h.match_stake_id = s.id where h.user_id = ${id}))`)} as at`),
    getWalletSettings(),
    read<{ balance: number }>(sql`select coalesce(sum(amount_minor), 0)::float8 as balance from ledger_entries where wallet_id = ${wallet?.id ?? ""}`),
  ]);
  return { live, waiting, sessions, lastMatch: last[0].at === null ? null : new Date(last[0].at), settings, balance: ledger.balance };
}
export type Situation = Awaited<ReturnType<typeof getSituation>>;

/** What one waiting request pays: fixed when it was asked, or today's price on the old ones. */
export const payoutOf = (request: Pick<typeof withdrawalRequests.$inferSelect, "payoutMinor" | "payoutCurrency" | "amountMinor">, settings: Situation["settings"]) =>
  money(request.payoutMinor ?? request.amountMinor * settings.sellMinorPerPoint, request.payoutCurrency ?? settings.currency);

export const money = (minor: number, currency: string) => wide(formatMoney(minor, currency));

// ---------------------------------------------------------------------------
// The movements of its points
// ---------------------------------------------------------------------------

/** Every line of the ledger on this wallet, its kind, and the balance after it. Filter after, never before. */
const moves = (walletId: string) => sql`(
  select e.id, t.id as tx, t.type, t.metadata as meta, t.wallet_id = e.wallet_id as own,
    e.amount_minor::float8 as delta, e.created_at as at, null::text as failed,
    (sum(e.amount_minor) over (order by e.created_at, e.id))::float8 as after,
    case
      when t.type = 'stake' then case when e.amount_minor < 0 then 'stake' else 'back' end
      when t.type = 'payout' then 'win'
      when t.type = 'refund' then case when t.metadata->>'withdrawalRequestId' is null then 'back' else 'wdback' end
      when t.type = 'withdrawal' then case when e.amount_minor < 0 then 'wd' else 'wdback' end
      when t.type = 'deposit' then 'sale'
      when t.metadata->>'referralId' is not null then 'ref'
      when t.metadata->>'kind' in ('commission', 'agent_cash') or (t.metadata->>'kind' = 'agent' and t.wallet_id <> e.wallet_id) then 'agent'
      when t.metadata->>'kind' = 'agent' then case when e.amount_minor > 0 then 'sale' else 'wd' end
      when t.metadata->>'kind' = 'sale' and e.amount_minor > 0 then 'sale'
      when t.metadata->>'kind' = 'gift' and e.amount_minor > 0 then 'gift'
      when e.amount_minor > 0 then 'corr'
      else 'take'
    end as cat
  from ledger_entries e
  join wallet_transactions t on t.id = e.transaction_id
  where e.wallet_id = ${walletId}
)`;

const during = ({ from, before }: Pick<DossierPeriod, "from" | "before">) =>
  sql`${from ? sql`m.at >= ${utc(from)}` : sql`true`} and ${before ? sql`m.at < ${utc(before)}` : sql`true`}`;

export async function getTotals(walletId: string | undefined, period: Pick<DossierPeriod, "from" | "before"> = { from: null, before: null }): Promise<Totals> {
  if (!walletId) return {};
  const rows = await read<{ cat: Cat; count: number; sum: number }>(
    sql`select cat, count(*)::int as count, sum(delta)::float8 as sum from ${moves(walletId)} m where ${during(period)} group by cat`,
  );
  return Object.fromEntries(rows.map(({ cat, ...total }) => [cat, total]));
}

/** The figures of these days, and the ledger read a second time to compare. */
export async function getFigures(walletId: string | undefined, period: DossierPeriod): Promise<PeriodFigures> {
  const none = { open: 0, close: 0, ledger: 0, added: 0, taken: 0, count: 0, totals: {} };
  if (!walletId) return none;
  const { from, before } = period;
  const lastBefore = (date: Date | null) =>
    sql`coalesce((select m.after from ${moves(walletId)} m where ${date ? sql`m.at < ${utc(date)}` : sql`true`} order by m.at desc, m.id desc limit 1), 0)::float8`;
  const [[row], totals] = await Promise.all([
    read<Omit<PeriodFigures, "totals">>(sql`
      select ${from ? lastBefore(from) : sql`0::float8`} as open, ${lastBefore(before)} as close,
        (select coalesce(sum(amount_minor), 0) from ledger_entries where wallet_id = ${walletId} and ${before ? sql`created_at < ${utc(before)}` : sql`true`})::float8 as ledger,
        coalesce(sum(m.delta) filter (where m.delta > 0), 0)::float8 as added,
        coalesce(-sum(m.delta) filter (where m.delta < 0), 0)::float8 as taken,
        count(*)::int as count
      from ${moves(walletId)} m where ${during(period)}`),
    getTotals(walletId, period),
  ]);
  return { ...row, totals };
}

interface MoveRow {
  id: string;
  tx: string;
  type: string;
  meta: Record<string, string | number | undefined> | null;
  own: boolean;
  delta: number;
  after: number;
  at: number;
  /** The state of a movement which did not go through; null for the others. */
  failed: string | null;
  cat: Cat;
}

export interface Movement {
  id: string;
  tx: string;
  cat: Cat;
  delta: number;
  before: number;
  after: number;
  at: Date;
  title: string;
  why: string;
  /** The other side: an account of the site, a pot, an agent. */
  other: string;
  /** The players on the other side. */
  who: string[];
  /** The administrator who wrote it, or null for the site alone. */
  by: string | null;
  /** For a sale: « 50 000 BIF », « pas noté ». */
  money: string | null;
  match: { id: string; number: number } | null;
  /** « Échoué »: it moved nothing. */
  failed: string | null;
}

const BACK: Record<string, string> = {
  left: "parti avant le début",
  closed: "table fermée",
  draw: "partie nulle",
  outage: "panne du site",
  void: "partie annulée",
  cancel: "partie annulée",
  abandoned: "plus personne n’était connecté",
  admin: "rendue par l’admin",
};

const text = (value: unknown) => (typeof value === "string" ? value : "");
const plain = (value: string) => value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** What each line is about, in a few reads for the whole page. */
async function describe(me: string, rows: MoveRow[]): Promise<Movement[]> {
  // A whole export: the lists of ids of one read stay short.
  if (rows.length > 1000) return [...(await describe(me, rows.slice(0, 1000))), ...(await describe(me, rows.slice(1000)))];
  const ids = (name: string) => [...new Set(rows.map(({ meta }) => text(meta?.[name])).filter(Boolean))];
  const [stakes, requests, invited, operations, cash] = await Promise.all([
    readStakes(ids("stakeId")),
    ids("withdrawalRequestId").length ? db.select().from(withdrawalRequests).where(inArray(withdrawalRequests.id, ids("withdrawalRequestId"))) : [],
    ids("referralId").length ? db.select().from(referrals).where(inArray(referrals.id, ids("referralId"))) : [],
    ids("operationId").length ? db.select().from(agentOperations).where(inArray(agentOperations.id, ids("operationId"))) : [],
    rows.some(({ cat }) => cat === "sale") ? db.select().from(cashEntries).where(inArray(cashEntries.transactionId, rows.filter(({ cat }) => cat === "sale").map(({ tx }) => tx))) : [],
  ]);
  const people = await peopleOf([
    ...ids("adminId"),
    ...requests.flatMap(({ decidedBy }) => decidedBy ?? []),
    ...invited.flatMap(({ inviterId, friendId }) => [inviterId, friendId]),
    ...operations.flatMap(({ agentId, playerId }) => [agentId ?? "", playerId ?? ""]),
    ...[...stakes.values()].flatMap(({ seats }) => seats.map(({ userId }) => userId)),
  ]);
  const name = (id: string | null | undefined) => (id ? (people.get(id)?.name ?? "Un joueur") : "");
  const settings = await getWalletSettings();

  return rows.map((row) => {
    const { id, tx, cat, delta, after, meta, failed } = row;
    const line: Movement = {
      id,
      tx,
      cat,
      delta,
      before: after - delta,
      after,
      at: new Date(row.at),
      title: TITLES[cat],
      why: text(meta?.reason),
      other: "Compte du site",
      who: [],
      by: meta?.adminId ? name(text(meta.adminId)) : null,
      money: null,
      match: null,
      failed: failed && statusOf(failed).label,
    };

    const stake = stakes.get(text(meta?.stakeId));
    if (MATCH_CATS.includes(cat)) {
      const game = text(meta?.gameId) || stake?.gameId;
      line.other = stake ? `Cagnotte de la partie n° ${stake.number}` : "Cagnotte d’une partie";
      line.why = [game && gameLabel(game), stake && `partie n° ${stake.number}`].filter(Boolean).join(", ") || "Partie payante";
      const reason = text(meta?.reason);
      if (cat === "back" && reason) line.why += `, ${BACK[reason] ?? reason}`;
      if (cat === "win" && reason === "draw") line.title = "Part d’un joueur parti";
      else if (cat === "win" && Number(meta?.place) > 1) line.title = `Gain de la ${meta!.place}e place`;
      line.who = (stake?.seats ?? []).filter(({ userId }) => userId !== me).map(({ userId }) => name(userId));
      line.match = stake ? { id: stake.id, number: stake.number } : null;
      return line;
    }

    const request = requests.find((one) => one.id === meta?.withdrawalRequestId);
    const operation = operations.find((one) => one.id === meta?.operationId);
    if (meta?.kind === "agent" && operation) {
      const other = row.own ? operation.agentId : operation.playerId;
      line.other = name(other);
      line.who = [name(other)];
      if (cat === "wd") line.title = "Retrait chez un agent";
      if (cat === "agent") line.title = delta > 0 ? "Points reçus d’un joueur" : "Points vendus à un joueur";
      line.money = money(operation.moneyMinor, operation.currency);
    } else if (cat === "agent") {
      line.title = meta?.kind === "commission" ? "Commissions" : "Points rendus au bureau";
    } else if (request) {
      line.other = "Retraits en attente";
      line.why = cat === "wd" ? `${payoutOf(request, settings)} à verser` : (request.adminNote ?? "");
      line.by = cat === "wdback" ? name(request.decidedBy) || null : null;
    } else if (cat === "ref") {
      const referral = invited.find((one) => one.id === meta?.referralId);
      const other = referral && (referral.inviterId === me ? referral.friendId : referral.inviterId);
      line.why = !referral ? "" : referral.inviterId === me ? `${name(other)} a fini 3 parties` : `Invité par ${name(other)}`;
      line.who = other ? [name(other)] : [];
    } else if (cat === "sale") {
      const paid = cash.find((one) => one.transactionId === tx);
      line.money = paid ? money(paid.amountMinor, paid.currency) : "pas noté";
    } else if (meta?.exclusionId) {
      line.title = delta > 0 ? "Points rendus" : "Points repris";
    } else if (meta?.kind === "account_deleted") {
      line.title = "Points repris";
    }
    return line;
  });
}

/** The balance after, in the order it was written; the ones of the same instant keep theirs. */
const LAST_FIRST = sql`order by m.at desc, m.id desc`;
const COLUMNS = sql`m.id, m.tx, m.type, m.meta, m.own, m.delta, m.after, ${ms(sql`m.at`)} as at, m.cat, m.failed`;

/** What the search of « Points » looks at: the players, the reason, the reference, the name of the movement. */
async function searchOf(me: string, search: string): Promise<SQL> {
  if (!search) return sql`true`;
  const wanted = plain(search);
  const found = like(search);
  const number = /^(?:partie\s*)?(?:n°\s*)?(\d{1,9})$/i.exec(search)?.[1];
  const ids = number
    ? await read<{ id: string }>(sql`select id from (select id, row_number() over (order by created_at, id) as n from match_stakes where return_seconds is not null) s where n = ${Number(number)}`)
    : [];
  const cats = CATS.map(([cat]) => cat).filter((cat) => plain(TITLES[cat]).includes(wanted));
  const games = GAMES.filter((game) => plain(gameName(game)).includes(wanted)).map(({ id }) => id);
  const named = sql`coalesce(p.username, u.name) ilike ${found}`;
  return sql`(m.cat in ${inside(cats)}
    or m.meta->>'gameId' in ${inside(games)}
    or m.meta->>'stakeId' in ${inside(ids.map(({ id }) => id))}
    or m.meta->>'reason' ilike ${found}
    or m.tx ilike ${found}
    or exists (select 1 from match_stake_holds h join "user" u on u.id = h.user_id left join profiles p on p.user_id = u.id
      where h.match_stake_id = m.meta->>'stakeId' and u.id <> ${me} and ${named})
    or exists (select 1 from referrals r join "user" u on u.id in (r.inviter_id, r.friend_id) left join profiles p on p.user_id = u.id
      where r.id = m.meta->>'referralId' and u.id <> ${me} and ${named})
    or exists (select 1 from agent_operations o join "user" u on u.id in (o.agent_id, o.player_id) left join profiles p on p.user_id = u.id
      where o.id = m.meta->>'operationId' and u.id <> ${me} and ${named})
    or exists (select 1 from withdrawal_requests w where w.id = m.meta->>'withdrawalRequestId' and m.cat = 'wdback' and w.admin_note ilike ${found}))`;
}

/** The movements asked, last one first, and what they add up to. The ones which failed count for nothing. */
export async function listMovements(
  me: string,
  walletId: string | undefined,
  { period, cats, search = "", limit, byAdmin }: { period: Pick<DossierPeriod, "from" | "before">; cats?: readonly Cat[]; search?: string; limit: number; byAdmin?: boolean },
) {
  if (!walletId) return { rows: [], total: 0, failed: 0, added: 0, taken: 0 };
  const where = sql`${during(period)} and ${cats ? sql`m.cat in ${inside(cats)}` : sql`true`} and ${await searchOf(me, search)}
    and ${byAdmin ? sql`(m.meta->>'adminId' is not null or m.cat = 'wdback')` : sql`true`}`;
  // A movement without any line in the ledger: grey, and only when no kind is chosen.
  const source = cats
    ? sql`${moves(walletId)} m`
    : sql`(select * from ${moves(walletId)} done union all
        select t.id, t.id, t.type, t.metadata, true, 0, t.created_at, t.status, 0,
          case t.type when 'withdrawal' then 'wd' when 'stake' then 'stake' when 'payout' then 'win' when 'refund' then 'back' when 'deposit' then 'sale' else 'corr' end
        from wallet_transactions t
        where t.wallet_id = ${walletId} and not exists (select 1 from ledger_entries e where e.transaction_id = t.id)) m`;
  const [[sums], rows] = await Promise.all([
    read<{ total: number; failed: number; added: number; taken: number }>(sql`
      select (count(*) filter (where m.failed is null))::int as total, (count(*) filter (where m.failed is not null))::int as failed,
        coalesce(sum(m.delta) filter (where m.delta > 0), 0)::float8 as added,
        coalesce(-sum(m.delta) filter (where m.delta < 0), 0)::float8 as taken
      from ${source} where ${where}`),
    read<MoveRow>(sql`select ${COLUMNS} from ${source} where ${where} ${LAST_FIRST} limit ${limit}`),
  ]);
  return { ...sums, rows: await describe(me, rows) };
}

/** The curve: every movement of these days, fewer when there are too many to draw. */
export async function getCurve(me: string, walletId: string | undefined, period: DossierPeriod): Promise<Movement[]> {
  if (!walletId) return [];
  const rows = await read<MoveRow>(sql`select ${COLUMNS} from ${moves(walletId)} m where ${during(period)} order by m.at, m.id`);
  // shortcut: 400 points are more than the pixels of a phone, thin them in SQL when a player has 100 000 movements.
  return describe(me, thin(rows, 400));
}

export interface Leg {
  name: string;
  amount: number;
}

/** One movement of this account and every line it wrote: they add up to zero. */
export async function getMovement(me: string, walletId: string | undefined, id: string) {
  if (!walletId) return null;
  const rows = await read<MoveRow>(sql`select ${COLUMNS} from ${moves(walletId)} m where m.id = ${id}`);
  const [movement] = await describe(me, rows);
  if (!movement) return null;
  const lines = await read<{ id: string; account: string; amount: number; name: string | null }>(sql`
    select e.id, e.account, e.amount_minor::float8 as amount, coalesce(p.username, u.name) as name
    from ledger_entries e left join wallets w on w.id = e.wallet_id left join "user" u on u.id = w.user_id left join profiles p on p.user_id = u.id
    where e.transaction_id = ${movement.tx} order by e.id <> ${id}, e.amount_minor`);
  const legs: Leg[] = lines.map(({ account, amount, name }) => ({
    amount,
    name:
      name ??
      (account === SITE_ACCOUNT
        ? movement.cat === "win"
          ? "Part du site"
          : "Compte du site"
        : account === WITHDRAWALS_ACCOUNT
          ? "Retraits en attente"
          : account.startsWith("escrow:")
            ? movement.other
            : "Hors du site"),
  }));
  return { movement, legs };
}

// ---------------------------------------------------------------------------
// The paid matches
// ---------------------------------------------------------------------------

export interface StakeInfo {
  id: string;
  number: number;
  gameId: string;
  entry: number;
  status: string;
  winnerUserId: string | null;
  at: Date;
  startedAt: Date | null;
  seconds: number;
  seats: { userId: string; entry: number; got: number; hold: string }[];
}

/**
 * These paid matches and what each player really paid and received, read in
 * the ledger. Whoever got their entry back before the start did not play.
 */
async function readStakes(stakeIds: string[]): Promise<Map<string, StakeInfo>> {
  if (!stakeIds.length) return new Map();
  const early = sql`(t.type = 'refund' and t.metadata->>'reason' = 'left')`;
  const [stakes, seats] = await Promise.all([
    db.select({ stake: matchStakes, number: MATCH_NUMBER }).from(matchStakes).where(inArray(matchStakes.id, stakeIds)),
    read<{ stake: string; userId: string; entry: number; got: number; hold: string | null }>(sql`
      select s.id as stake, w.user_id as "userId", h.status as hold,
        coalesce(-sum(e.amount_minor) filter (where t.type = 'stake' or ${early}), 0)::float8 as entry,
        coalesce(sum(e.amount_minor) filter (where t.type <> 'stake' and not coalesce(${early}, false)), 0)::float8 as got
      from match_stakes s
      join ledger_entries x on x.account = 'escrow:' || s.room_id
      join wallet_transactions t on t.id = x.transaction_id
      join ledger_entries e on e.transaction_id = t.id and e.wallet_id is not null
      join wallets w on w.id = e.wallet_id
      left join match_stake_holds h on h.match_stake_id = s.id and h.user_id = w.user_id
      where s.id in ${inside(stakeIds)}
      group by s.id, w.user_id, h.status
      having coalesce(-sum(e.amount_minor) filter (where t.type = 'stake' or ${early}), 0) > 0
      order by min(e.created_at), w.user_id`),
  ]);
  return new Map(
    stakes.map(({ stake, number }) => [
      stake.id,
      {
        id: stake.id,
        number,
        gameId: stake.gameId,
        entry: stake.stakeMinor,
        status: stake.status,
        winnerUserId: stake.winnerUserId,
        at: stake.startedAt ?? stake.createdAt,
        startedAt: stake.startedAt,
        seconds: stake.settledAt && stake.startedAt ? Math.round((+stake.settledAt - +stake.startedAt) / 1000) : 0,
        seats: seats.filter((seat) => seat.stake === stake.id).map(({ userId, entry, got, hold }) => ({ userId, entry, got, hold: hold ?? "" })),
      },
    ]),
  );
}

export type Outcome = "win" | "loss" | "draw" | "back" | "live" | "left";

function outcomeOf(stake: StakeInfo, userId: string): Outcome {
  const seat = stake.seats.find((one) => one.userId === userId);
  if (stake.status === "void") return "back";
  if (stake.status !== "settled") return seat?.hold === "forfeited" ? "left" : "live";
  if (!stake.winnerUserId) return seat && seat.got === 0 ? "loss" : "draw";
  return stake.winnerUserId === userId || (seat && seat.got > seat.entry) ? "win" : "loss";
}

/** One paid match, all its players, and where its pot went. */
export async function getStake(id: string) {
  const stake = (await readStakes([id])).get(id);
  if (!stake) return null;
  const [people, [pot]] = await Promise.all([
    peopleOf(stake.seats.map(({ userId }) => userId)),
    read<{ left: number; site: number }>(sql`
      select coalesce(sum(x.amount_minor), 0)::float8 as left,
        coalesce(sum((select sum(f.amount_minor) from ledger_entries f where f.transaction_id = x.transaction_id and f.account = ${SITE_ACCOUNT})), 0)::float8 as site
      from ledger_entries x where x.account = (select 'escrow:' || room_id from match_stakes where id = ${id})`),
  ]);
  const seats = stake.seats.map((seat) => {
    const person = people.get(seat.userId);
    return { ...seat, name: person?.name ?? "Un joueur", image: person?.image ?? null, gone: person?.gone ?? true, outcome: outcomeOf(stake, seat.userId) };
  });
  return {
    ...stake,
    seats,
    over: stake.status === "settled" || stake.status === "void",
    pot: seats.reduce((sum, seat) => sum + seat.entry, 0),
    given: seats.reduce((sum, seat) => sum + seat.got, 0),
    site: pot.site,
    left: pot.left,
  };
}
export type StakeDetail = NonNullable<Awaited<ReturnType<typeof getStake>>>;

const seatOf = (userId: string) => sql`select match_stake_id from match_stake_holds where user_id = ${userId}`;

// ---------------------------------------------------------------------------
// With whom
// ---------------------------------------------------------------------------

/** Accounts seen on the same known connection, the oldest one first. */
export async function getLinked(userId: string): Promise<Person[]> {
  const mine = db.selectDistinct({ address: connections.ipAddress }).from(connections).where(and(eq(connections.userId, userId), KNOWN_PLACE));
  const rows = await db
    .select({ id: connections.userId })
    .from(connections)
    .innerJoin(user, eq(user.id, connections.userId))
    .where(and(ne(connections.userId, userId), KNOWN_PLACE, inArray(connections.ipAddress, mine), eq(user.isBot, false), isNull(user.deletedAt)))
    .groupBy(connections.userId)
    .orderBy(sql`max(${user.createdAt})`);
  const people = await peopleOf(rows.map(({ id }) => id));
  return rows.flatMap(({ id }) => people.get(id) ?? []);
}

export interface RelationRow extends Relation {
  name: string;
  image: string | null;
  isBot: boolean;
  gone: boolean;
  linked: boolean;
  invited: boolean;
  inviter: boolean;
}

/** Everybody this account met in a paid match, or is tied to by the referral. */
export async function getRelations(userId: string) {
  const [settled, invited, linked, givenBack, [check]] = await Promise.all([
    db
      .select({ id: matchStakes.id })
      .from(matchStakes)
      .where(and(eq(matchStakes.status, "settled"), sql`${matchStakes.returnSeconds} is not null`, sql`${matchStakes.id} in (${seatOf(userId)})`)),
    db.select().from(referrals).where(or(eq(referrals.inviterId, userId), eq(referrals.friendId, userId))),
    getLinked(userId),
    read<{ to: string; amount: number }>(sql`
      select t.metadata->>'to' as to, sum(t.gross_amount)::float8 as amount from wallet_transactions t join wallets w on w.id = t.wallet_id
      where w.user_id = ${userId} and t.metadata->>'to' is not null group by 1`),
    // The same result, straight from the lines of its wallet.
    read<{ result: number }>(sql`
      select coalesce(sum(e.amount_minor), 0)::float8 as result from ledger_entries e
      join wallets w on w.id = e.wallet_id join wallet_transactions t on t.id = e.transaction_id
      join match_stakes s on s.id = t.metadata->>'stakeId'
      where w.user_id = ${userId} and w.currency = ${POINTS_CURRENCY} and t.type in ('stake', 'payout', 'refund') and s.status = 'settled'`),
  ]);
  const stakes = await readStakes(settled.map(({ id }) => id));
  const matches: SettledMatch[] = [...stakes.values()].map(({ id, at, seconds, seats }) => ({ id, startedAt: at, seconds, seats }));
  const { people, site, result } = relationsOf(userId, matches);
  const tied = invited.map(({ inviterId, friendId }) => (inviterId === userId ? friendId : inviterId));
  for (const id of tied) {
    if (!people.has(id)) people.set(id, { userId: id, matches: [], won: 0, lost: 0, net: 0, took: 0 });
  }
  const persons = await peopleOf([...people.keys()]);
  const rows: RelationRow[] = [...people.values()]
    .map((row) => {
      const person = persons.get(row.userId);
      const back = givenBack.find(({ to }) => to === row.userId)?.amount ?? 0;
      return {
        ...row,
        took: Math.max(0, row.took - back),
        name: person?.name ?? "Un joueur",
        image: person?.image ?? null,
        isBot: person?.isBot ?? false,
        gone: person?.gone ?? true,
        linked: linked.some(({ id }) => id === row.userId),
        invited: invited.some(({ inviterId, friendId }) => inviterId === userId && friendId === row.userId),
        inviter: invited.some(({ inviterId, friendId }) => friendId === userId && inviterId === row.userId),
      };
    })
    .sort((a, b) => b.net - a.net || b.matches.length - a.matches.length || a.name.localeCompare(b.name));
  return { rows, matches, linked, site, result, gap: check.result - result };
}
export type Relations = Awaited<ReturnType<typeof getRelations>>;

/** The matches these two players paid, the last one first. */
export async function getPaidTogether(me: string, other: string) {
  const ids = await db
    .select({ id: matchStakes.id })
    .from(matchStakes)
    .where(and(eq(matchStakes.status, "settled"), sql`${matchStakes.id} in (${seatOf(me)})`, sql`${matchStakes.id} in (${seatOf(other)})`));
  const stakes = [...(await readStakes(ids.map(({ id }) => id))).values()].filter(({ seats }) => [me, other].every((id) => seats.some(({ userId }) => userId === id)));
  return listRows(me, stakes.sort((a, b) => +b.at - +a.at));
}

// ---------------------------------------------------------------------------
// The matches
// ---------------------------------------------------------------------------

export interface MatchRow {
  key: string;
  gameId: string;
  /** « Aline et Eric », « un robot », « un joueur sans fiche » */
  against: string;
  outcome: Outcome;
  at: Date;
  seconds: number;
  stake: { id: string; number: number; entry: number } | null;
  /** Null for a free match, or a paid one which is not over. */
  net: number | null;
  rating: number | null;
}

const listNames = (names: string[]) => (names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} et ${names.at(-1)}`);

async function listRows(me: string, stakes: StakeInfo[]): Promise<MatchRow[]> {
  const people = await peopleOf(stakes.flatMap(({ seats }) => seats.map(({ userId }) => userId)));
  return stakes.map((stake) => {
    const mine = stake.seats.find(({ userId }) => userId === me);
    const outcome = outcomeOf(stake, me);
    return {
      key: stake.id,
      gameId: stake.gameId,
      against: listNames(stake.seats.filter(({ userId }) => userId !== me).map(({ userId }) => people.get(userId)?.name ?? "un joueur")) || "personne",
      outcome,
      at: stake.at,
      seconds: stake.seconds,
      stake: { id: stake.id, number: stake.number, entry: stake.entry },
      net: outcome === "live" || outcome === "left" ? null : (mine?.got ?? 0) - (mine?.entry ?? 0),
      rating: null,
    };
  });
}

export type PayFilter = "all" | "paid" | "free";

/** Every match of this account, finished or not, last one first. */
export async function listAccountMatches(userId: string, { pay = "all", limit }: { pay?: PayFilter; limit: number }) {
  const paid = sql`(select s.id from match_stakes s where s.room_id = g.room_id and s.return_seconds is not null and s.id in (${seatOf(userId)}) limit 1)`;
  // Paid, but without a result line: not over, given back, or lost with the server.
  const all = sql`(
    select g.room_id as room, ${paid} as stake, g.played_at as at from game_matches g where g.user_id = ${userId}
    union all
    select s.room_id, s.id, coalesce(s.started_at, s.created_at) from match_stakes s
    join match_stake_holds h on h.match_stake_id = s.id and h.user_id = ${userId}
    where s.return_seconds is not null
      and not exists (select 1 from game_matches g where g.room_id = s.room_id and g.user_id = ${userId})
      and not exists (select 1 from wallet_transactions t where t.idempotency_key = 'paid:seat:' || h.seat_id || ':back' and t.metadata->>'reason' = 'left')
  )`;
  const where = pay === "all" ? sql`true` : pay === "paid" ? sql`stake is not null` : sql`stake is null`;
  const [[{ total }], page] = await Promise.all([
    read<{ total: number }>(sql`select count(*)::int as total from ${all} a where ${where}`),
    read<{ room: string; stake: string | null; at: number }>(sql`select room, stake, ${ms(sql`at`)} as at from ${all} a where ${where} order by a.at desc, room limit ${limit}`),
  ]);
  const [played, stakes] = await Promise.all([
    readMatches(page.map(({ room }) => room)),
    readStakes(page.flatMap(({ stake }) => stake ?? [])),
  ]);
  const paidRows = new Map((await listRows(userId, [...stakes.values()])).map((row) => [row.key, row]));
  const rows = page.flatMap(({ room, stake, at }): MatchRow[] => {
    const row = stake ? paidRows.get(stake) : undefined;
    const match = played.find(({ roomId }) => roomId === room);
    const mine = match?.players.find((player) => player.userId === userId);
    if (!match || !mine) return row ? [row] : [];
    const others = match.players.filter((player) => player !== mine).map((player) => (player.isBot ? "un robot" : player.name));
    const missing = match.playerCount - match.players.length;
    if (missing > 0) others.push(missing > 1 ? `${missing} joueurs sans fiche` : "un joueur sans fiche");
    return [
      {
        key: room,
        gameId: match.gameId,
        against: row?.against ?? (listNames(others) || "personne"),
        outcome: row?.outcome === "back" ? "back" : mine.outcome,
        at: new Date(at),
        seconds: match.seconds,
        stake: row?.stake ?? null,
        net: row?.net ?? null,
        rating: mine.ratingChange,
      },
    ];
  });
  return { rows, total };
}

/** Its results by game, and its ratings. */
export async function getPlay(userId: string) {
  const [games, stats, [paid]] = await Promise.all([
    db
      .select({
        gameId: gameMatches.gameId,
        played: rowCount(),
        wins: sql<number>`(count(*) filter (where ${gameMatches.outcome} = 'win'))::int`,
        losses: sql<number>`(count(*) filter (where ${gameMatches.outcome} = 'loss'))::int`,
        draws: sql<number>`(count(*) filter (where ${gameMatches.outcome} = 'draw'))::int`,
        seconds: sql<number>`coalesce(sum(${gameMatches.durationSeconds}), 0)::int`,
      })
      .from(gameMatches)
      .where(eq(gameMatches.userId, userId))
      .groupBy(gameMatches.gameId)
      .orderBy(desc(rowCount())),
    db.select().from(gameStats).where(eq(gameStats.userId, userId)),
    read<{ result: number }>(sql`
      select coalesce(sum(e.amount_minor), 0)::float8 as result from ledger_entries e
      join wallets w on w.id = e.wallet_id join wallet_transactions t on t.id = e.transaction_id join match_stakes s on s.id = t.metadata->>'stakeId'
      where w.user_id = ${userId} and s.status = 'settled' and t.type in ('stake', 'payout', 'refund')`),
  ]);
  return { games: games.map((game) => ({ ...game, stats: stats.find((row) => row.gameId === game.gameId) ?? null })), result: paid.result };
}

// ---------------------------------------------------------------------------
// Real money, signals, notes
// ---------------------------------------------------------------------------

/** « 150 000 BIF et 20 USD » */
const moneyList = (rows: { currency: string; minor: number }[]) => listNames(rows.map(({ currency, minor }) => money(minor, currency)));

/** What was paid and sent, as written in the cash book. A sale older than it has no line. */
export async function getRealMoney(userId: string, walletId: string | undefined) {
  const [sold, sent, [missing], atAgent] = await Promise.all([
    read<{ currency: string; minor: number }>(sql`
      select c.currency, sum(c.amount_minor)::float8 as minor from cash_entries c join wallet_transactions t on t.id = c.transaction_id
      where c.kind = 'sale' and t.wallet_id = ${walletId ?? ""} group by c.currency order by 1`),
    read<{ currency: string; minor: number }>(sql`
      select c.currency, -sum(c.amount_minor)::float8 as minor from cash_entries c join withdrawal_requests r on r.id = c.withdrawal_request_id
      where c.kind = 'withdrawal' and r.user_id = ${userId} group by c.currency order by 1`),
    read<{ sales: number; payouts: number }>(sql`
      select (select count(*) from ${moves(walletId ?? "")} m where m.cat = 'sale' and coalesce(m.meta->>'kind', '') <> 'agent'
          and not exists (select 1 from cash_entries c where c.transaction_id = m.tx))::int as sales,
        (select count(*) from withdrawal_requests r where r.user_id = ${userId} and r.status = 'paid'
          and not exists (select 1 from cash_entries c where c.withdrawal_request_id = r.id))::int as payouts`),
    read<{ kind: "deposit" | "withdrawal"; currency: string; minor: number }>(sql`
      select kind, currency, sum(money_minor)::float8 as minor from agent_operations
      where player_id = ${userId} and status = 'done' and kind in ('deposit', 'withdrawal') group by kind, currency order by 1, 2`),
    ]);
  const agentMoney = (kind: string) => moneyList(atAgent.filter((row) => row.kind === kind));
  const boughtRows = [...sold, ...atAgent.filter(({ kind }) => kind === "deposit")];
  const byCurrency = [...Map.groupBy(boughtRows, ({ currency }) => currency)].map(([currency, rows]) => ({ currency, minor: rows.reduce((sum, { minor }) => sum + minor, 0) }));
  return {
    sold: moneyList(sold),
    sent: moneyList(sent),
    missing,
    agentIn: agentMoney("deposit"),
    agentOut: agentMoney("withdrawal"),
    /** To the site or to an agent, for the sentence. */
    bought: byCurrency.length ? moneyList(byCurrency) : null,
  };
}

export async function getReportsAbout(userId: string) {
  const rows = await db
    .select({ report: reports, by: NAME })
    .from(reports)
    .innerJoin(user, eq(user.id, reports.reporterId))
    .leftJoin(profiles, eq(profiles.userId, user.id))
    .where(eq(reports.reportedId, userId))
    .orderBy(reports.createdAt);
  return rows.map(({ report, by }) => ({ by, text: report.text || REPORT_REASONS[report.reason], open: report.status === "open" }));
}

/** The facts of « À vérifier ». */
export async function getSignals(account: DossierAccount, given?: { relations: Relations; totals: Totals; situation: Pick<Situation, "waiting" | "settings"> }): Promise<Signal[]> {
  const { id, isBot } = account.user;
  if (isBot) return [];
  const [relations, totals, waiting, settings, about] = await Promise.all([
    given?.relations ?? getRelations(id),
    given?.totals ?? getTotals(account.wallet?.id),
    given?.situation.waiting ?? getWaitingWithdrawals(id),
    given?.situation.settings ?? getWalletSettings(),
    getReportsAbout(id),
  ]);
  const inviter = relations.rows.find((row) => row.inviter);
  const sources: [string, boolean][] = [
    ["du parrainage", sumCats(totals, "ref") > 0],
    ["des parties", sumCats(totals, "win") > 0],
    ["de cadeaux", sumCats(totals, "gift") > 0],
    ["de corrections", sumCats(totals, "corr") > 0],
  ];
  const [first] = waiting;
  return signalsOf(id, {
    linked: relations.linked,
    invited: relations.rows.filter((row) => row.invited).map(({ userId }) => userId),
    referralPoints: sumCats(totals, "ref"),
    inviter: inviter ? { id: inviter.userId, name: inviter.name } : null,
    relations: new Map(relations.rows.map((row) => [row.userId, row])),
    matches: relations.matches,
    names: (one) => relations.rows.find((row) => row.userId === one)?.name ?? "Un joueur",
    asked: first
      ? waiting.length === 1
        ? payoutOf(first, settings)
        : money(waiting.reduce((sum, row) => sum + (row.payoutMinor ?? row.amountMinor * settings.sellMinorPerPoint), 0), first.payoutCurrency ?? settings.currency)
      : null,
    bought: sumCats(totals, "sale") > 0,
    sources: sources.flatMap(([source, some]) => (some ? [source] : [])),
    reports: about,
  });
}

export const listNotes = (userId: string) =>
  db
    .select({ id: adminNotes.id, text: adminNotes.text, at: adminNotes.createdAt, by: NAME })
    .from(adminNotes)
    .leftJoin(user, eq(user.id, adminNotes.adminId))
    .leftJoin(profiles, eq(profiles.userId, user.id))
    .where(eq(adminNotes.userId, userId))
    .orderBy(desc(adminNotes.createdAt));

// ---------------------------------------------------------------------------
// The connections
// ---------------------------------------------------------------------------

const device = (userAgent: string | null) => deviceOf(userAgent).name.replace(" sur ", ", ");
const place = (address: string | null) => realAddress(address) ?? "Adresse pas connue";

export async function listDevices(userId: string) {
  const rows = await db.select().from(session).where(openSessions(userId)).orderBy(desc(session.updatedAt));
  return rows.map((row) => ({ id: row.id, device: device(row.userAgent), place: place(row.ipAddress), since: row.createdAt, seen: row.updatedAt }));
}

export async function listConnections(userId: string, limit: number) {
  const where = eq(connections.userId, userId);
  const [total, rows] = await Promise.all([
    db.$count(connections, where),
    db.select().from(connections).where(where).orderBy(desc(connections.createdAt), connections.id).limit(limit),
  ]);
  return { total, rows: rows.map((row) => ({ id: row.id, device: device(row.userAgent), place: place(row.ipAddress), at: row.createdAt, result: row.result })) };
}

// ---------------------------------------------------------------------------
// The whole life of the account
// ---------------------------------------------------------------------------

export const LIFE_FILTERS = [
  ["all", "Tout"],
  ["arg", "Points et argent"],
  ["par", "Parties"],
  ["con", "Connexions"],
  ["sig", "Signalements"],
  ["adm", "Admins"],
  ["cpt", "Compte"],
] as const;
export type LifeFilter = (typeof LIFE_FILTERS)[number][0];

export type LifeItem = { key: string; at: Date } & (
  | { kind: "movement"; movement: Movement }
  | { kind: "accepted"; by: string }
  | { kind: "paid"; by: string; money: string }
  | { kind: "match"; match: MatchRow }
  | { kind: "reported"; by: string; reason: string; text: string; closedAt: Date | null }
  | { kind: "reports"; who: string; reason: string }
  | { kind: "connection"; result: "in" | "refused" | "signup"; device: string; place: string }
  | { kind: "admin"; row: Awaited<ReturnType<typeof listAuditLog>>["rows"][number] }
  | { kind: "event"; event: "confirmed" | "leave" | "kept" }
  | { kind: "created"; inviter: string | null }
  | { kind: "renamed"; before: string }
  | { kind: "erased" }
);

/** The movements and the withdrawals already tell these actions. */
const TOLD = ["wallet.points.credit", "wallet.points.debit", "wallet.withdrawal.approve", "wallet.withdrawal.reject", "wallet.withdrawal.paid", "wallet.deposit.receive"];

/** The last `limit` things of each source, then the last `limit` of all. */
export async function listLife(account: DossierAccount, filter: LifeFilter, limit: number) {
  const { user: me, profile, wallet } = account;
  const wants = (...filters: LifeFilter[]) => filter === "all" || filters.includes(filter);
  const none = { items: [] as LifeItem[], total: 0 };

  const movements = async () => {
    const cats = CATS.map(([cat]) => cat).filter((cat) => !MATCH_CATS.includes(cat));
    const { rows, total } = await listMovements(me.id, wallet?.id, { period: readPeriod("all", "", ""), cats, limit, byAdmin: filter === "adm" });
    return { total, items: rows.map((movement): LifeItem => ({ key: movement.id, at: movement.at, kind: "movement", movement })) };
  };
  const withdrawals = async () => {
    const rows = await db
      .select({ request: withdrawalRequests, by: NAME })
      .from(withdrawalRequests)
      .leftJoin(user, eq(user.id, withdrawalRequests.decidedBy))
      .leftJoin(profiles, eq(profiles.userId, user.id))
      .where(and(eq(withdrawalRequests.userId, me.id), inArray(withdrawalRequests.status, ["approved", "paid"])));
    const settings = await getWalletSettings();
    const items = rows.flatMap(({ request, by }): LifeItem[] => [
      ...(request.decidedAt ? [{ key: `${request.id}:ok`, at: request.decidedAt, kind: "accepted" as const, by }] : []),
      ...(request.paidAt ? [{ key: `${request.id}:paid`, at: request.paidAt, kind: "paid" as const, by, money: payoutOf(request, settings) }] : []),
    ]);
    return { items, total: items.length };
  };
  const matches = async () => {
    const { rows, total } = await listAccountMatches(me.id, { limit });
    return { total, items: rows.map((match): LifeItem => ({ key: match.key, at: match.at, kind: "match", match })) };
  };
  const signalled = async () => {
    const side = (mine: typeof reports.reportedId | typeof reports.reporterId, other: typeof reports.reportedId | typeof reports.reporterId) =>
      db
        .select({ report: reports, name: NAME })
        .from(reports)
        .innerJoin(user, eq(user.id, other))
        .leftJoin(profiles, eq(profiles.userId, user.id))
        .where(eq(mine, me.id));
    const [about, made] = await Promise.all([side(reports.reportedId, reports.reporterId), side(reports.reporterId, reports.reportedId)]);
    const items = [
      ...about.map(({ report, name }): LifeItem => ({ key: report.id, at: report.createdAt, kind: "reported", by: name, reason: REPORT_REASONS[report.reason], text: report.text, closedAt: report.decidedAt })),
      ...made.map(({ report, name }): LifeItem => ({ key: report.id, at: report.createdAt, kind: "reports", who: name, reason: REPORT_REASONS[report.reason] })),
    ];
    return { items, total: items.length };
  };
  const connected = async () => {
    const { rows, total } = await listConnections(me.id, limit);
    return { total, items: rows.map(({ id, at, ...row }): LifeItem => ({ key: id, at, kind: "connection", ...row })) };
  };
  const admins = async () => {
    const { rows, total } = await listAuditLog({ page: 1, pageSize: limit, search: "", targetUserId: me.id, except: TOLD });
    return { total, items: rows.map((row): LifeItem => ({ key: row.id, at: row.createdAt, kind: "admin", row })) };
  };
  const itself = async () => {
    const [events, [invited]] = await Promise.all([
      db.select().from(accountEvents).where(eq(accountEvents.userId, me.id)),
      db
        .select({ name: NAME, confirmedAt: referrals.confirmedAt })
        .from(referrals)
        .innerJoin(user, eq(user.id, referrals.inviterId))
        .leftJoin(profiles, eq(profiles.userId, user.id))
        .where(eq(referrals.friendId, me.id)),
    ]);
    const items: LifeItem[] = [
      { key: "created", at: me.createdAt, kind: "created", inviter: invited?.name ?? null },
      ...events.map((event): LifeItem => ({ key: event.id, at: event.createdAt, kind: "event", event: event.kind })),
    ];
    const said = (kind: string) => events.some((event) => event.kind === kind);
    // Older than the history of the account: only the referral wrote this day.
    if (!said("confirmed") && invited?.confirmedAt) items.push({ key: "confirmed", at: invited.confirmedAt, kind: "event", event: "confirmed" });
    if (profile?.previousUsername && profile.usernameChangedAt) items.push({ key: "renamed", at: profile.usernameChangedAt, kind: "renamed", before: profile.previousUsername });
    if (me.deletedAt) items.push({ key: "erased", at: me.deletedAt, kind: "erased" });
    return { items, total: items.length };
  };

  const parts = await Promise.all([
    wants("arg", "adm") ? movements() : none,
    wants("arg", "adm") ? withdrawals() : none,
    wants("par") ? matches() : none,
    wants("sig") ? signalled() : none,
    wants("con") ? connected() : none,
    wants("adm") ? admins() : none,
    wants("cpt") ? itself() : none,
  ]);
  return {
    total: parts.reduce((sum, part) => sum + part.total, 0),
    items: parts
      .flatMap((part) => part.items)
      .sort((a, b) => +b.at - +a.at)
      .slice(0, limit),
  };
}
