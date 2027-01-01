/**
 * The file of a player: every calculation of the page, without the database.
 * Tested in dossier.test.ts.
 */
import type { AdminIconName } from "@/components/admin/icons";
import { count, points, signedPoints } from "@/components/wallet/wallet-shared";
import { formatDay, startOfDay, ZONE_HOURS } from "./format";
import { WATCH } from "./paid-watch";

export const TABS = [
  ["resume", "Résumé"],
  ["points", "Points"],
  ["parties", "Parties"],
  ["relations", "Avec qui"],
  ["connexions", "Connexions"],
  ["vie", "Historique"],
] as const;
export type Tab = (typeof TABS)[number][0];

/** How many lines at first, and with each « Voir les… d’avant ». */
export const LINES_STEP = 20;

export const listOf = (names: string[]) =>
  names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} et ${names.at(-1)}`;

/** « 1 partie », « 6 parties » */
export const several = (value: number, word: string) => `${count(value)} ${word}${Math.abs(value) > 1 ? "s" : ""}`;

const sumOf = <T,>(rows: T[], value: (row: T) => number) => rows.reduce((sum, row) => sum + value(row), 0);

// ---------------------------------------------------------------------------
// Movements by kind
// ---------------------------------------------------------------------------

/** In the order of « De zéro au solde ». */
export const CATS = [
  ["sale", "Achetés"],
  ["gift", "Cadeaux"],
  ["corr", "Ajoutés"],
  ["ref", "Parrainage"],
  ["win", "Parties gagnées"],
  ["back", "Entrées rendues"],
  ["wdback", "Retraits rendus"],
  ["agent", "Comme agent"],
  ["stake", "Entrées payées"],
  ["wd", "Retraits"],
  ["take", "Repris par l’admin"],
] as const;
export type Cat = (typeof CATS)[number][0];
export const CAT_KEYS = CATS.map(([key]) => key);
/** The matches are told apart in the history. */
export const MATCH_CATS: readonly Cat[] = ["stake", "win", "back"];

export const LOOK: Record<Cat, { icon: AdminIconName; color: string }> = {
  sale: { icon: "add", color: "#c98a05" },
  gift: { icon: "gift", color: "#d63384" },
  corr: { icon: "add", color: "#6b6380" },
  ref: { icon: "gift", color: "#d63384" },
  win: { icon: "up", color: "#12a35a" },
  back: { icon: "back", color: "#1f7fe0" },
  wdback: { icon: "back", color: "#1f7fe0" },
  agent: { icon: "agents", color: "#5b3fd0" },
  stake: { icon: "down", color: "#5b3fd0" },
  wd: { icon: "withdrawals", color: "#d9630f" },
  take: { icon: "points", color: "#e23a2b" },
};

export const TITLES: Record<Cat, string> = {
  sale: "Points achetés",
  gift: "Cadeau",
  corr: "Correction",
  ref: "Parrainage",
  win: "Partie gagnée",
  back: "Entrée rendue",
  wdback: "Retrait refusé, points rendus",
  agent: "Opération d’agent",
  stake: "Entrée payée",
  wd: "Retrait demandé",
  take: "Points retirés",
};

/** What each kind moved: how many times, and the sum with its sign. */
export type Totals = Partial<Record<Cat, { count: number; sum: number }>>;
export const sumCats = (totals: Totals, ...cats: Cat[]) => sumOf(cats, (cat) => totals[cat]?.sum ?? 0);

// ---------------------------------------------------------------------------
// Dates
// ---------------------------------------------------------------------------

export const PERIODS = ["all", "mois", "7", "dates"] as const;
export type PeriodKey = (typeof PERIODS)[number];

export interface DossierPeriod {
  key: PeriodKey;
  from: Date | null;
  /** The first moment after it. */
  before: Date | null;
  /** The days chosen, « 2026-12-20 ». */
  du: string;
  au: string;
  /** « en décembre », « sur 7 jours » */
  name: string;
}

const DAY_MS = 86_400_000;
const isDay = (text: string) => /^\d{4}-\d{2}-\d{2}$/.test(text) && !Number.isNaN(Date.parse(text));
/** Midnight in Burundi. */
const midnight = (day: string) => new Date(Date.parse(`${day}T00:00:00Z`) - ZONE_HOURS * 3_600_000);

/** « décembre », the current month in Burundi. */
export const monthName = (now = new Date()) =>
  new Intl.DateTimeFormat("fr-FR", { month: "long", timeZone: "Africa/Bujumbura" }).format(now);

export function readPeriod(key: PeriodKey | undefined, du: string, au: string, now = new Date()): DossierPeriod {
  const none = { from: null, before: null, du: "", au: "" };
  if (key === "mois") {
    const today = new Date(now.getTime() + ZONE_HOURS * 3_600_000).toISOString();
    return { ...none, key, from: midnight(`${today.slice(0, 7)}-01`), name: `en ${monthName(now)}` };
  }
  if (key === "7") return { ...none, key, from: startOfDay(6, now), name: "sur 7 jours" };
  if (key === "dates") {
    const from = isDay(du) ? midnight(du) : null;
    const last = isDay(au) ? midnight(au) : null;
    return {
      key,
      from,
      before: last && new Date(last.getTime() + DAY_MS),
      du: from ? du : "",
      au: last ? au : "",
      name: `du ${from ? formatDay(from, now) : "début"} au ${formatDay(last ?? now, now)}`,
    };
  }
  return { ...none, key: "all", name: "depuis le début" };
}

// ---------------------------------------------------------------------------
// From zero to the balance
// ---------------------------------------------------------------------------

export interface PeriodFigures {
  /** Before the first movement of the period. */
  open: number;
  /** After the last one, read in the balance which runs line by line. */
  close: number;
  /** The same, summed again straight from the ledger. */
  ledger: number;
  /** What came in, what went out. */
  added: number;
  taken: number;
  count: number;
  totals: Totals;
}

export function fallOf({ open, close, totals }: Pick<PeriodFigures, "open" | "close" | "totals">) {
  let run = open;
  let top = Math.max(open, close);
  const steps = CATS.flatMap(([cat, name]) => {
    const total = totals[cat];
    if (!total) return [];
    const start = run;
    run += total.sum;
    top = Math.max(top, run);
    return [{ cat, name, count: total.count, sum: total.sum, start, end: run }];
  });
  // The gifts after the entries: the bar may go under zero on the way.
  const bottom = Math.min(0, ...steps.map((step) => step.end));
  const width = top - bottom || 1;
  const at = (value: number) => (100 * (value - bottom)) / width;
  return { steps, at, size: (value: number) => (100 * Math.abs(value)) / width };
}

/** Start + in − out must be the balance, and the balance must be the ledger. */
export function checkOf(figures: PeriodFigures, period: Pick<DossierPeriod, "name">) {
  const { open, close, ledger, added, taken } = figures;
  const expected = open + added - taken;
  const gap = close - expected || ledger - expected;
  const text = `${open ? `${count(open)} au départ, ` : ""}${count(added)} entrés, ${count(taken)} sortis, donc ${count(expected)}`;
  return {
    gap,
    text: gap
      ? `Il y a un écart de ${signedPoints(gap)} : ${text}, mais le solde est ${count(expected + gap)}.`
      : `Le compte est juste : ${text}. ${`${several(figures.count, "mouvement")} ${period.name}.`.replace("..", ".")}`,
  };
}

// ---------------------------------------------------------------------------
// In one sentence
// ---------------------------------------------------------------------------

export function briefOf({
  name,
  totals,
  inPlay,
  waiting,
  bought,
}: {
  name: string;
  totals: Totals;
  /** In a match which is not over. */
  inPlay: number;
  /** In a withdrawal which waits. */
  waiting: number;
  /** « 150 000 BIF », null when nobody wrote it. */
  bought: string | null;
}): string {
  const sale = sumCats(totals, "sale");
  const played = sumCats(totals, "win", "back", "stake") + inPlay;
  const paid = -sumCats(totals, "wd", "wdback") - waiting;
  const others: [Cat, string][] = [
    ["ref", "reçus par parrainage"],
    ["gift", "offerts"],
    ["corr", "ajoutés en correction"],
  ];
  const parts = [
    ...others.filter(([cat]) => sumCats(totals, cat)).map(([cat, text]) => `${count(sumCats(totals, cat))} ${text}`),
    played !== 0 && `${count(Math.abs(played))} ${played > 0 ? "gagnés" : "perdus"} aux parties`,
    sumCats(totals, "agent") !== 0 && `${signedPoints(sumCats(totals, "agent"))} comme agent`,
    sumCats(totals, "take") !== 0 && `${count(-sumCats(totals, "take"))} repris par l’admin`,
    paid !== 0 && `${count(paid)} retirés`,
  ].filter((part) => part !== false);
  return [
    `${name} ${sale ? `a acheté ${points(sale)}${bought ? ` pour ${bought}` : ", pour un prix pas noté"}` : "n’a rien acheté"}.`,
    parts.length > 0 && `Au total : ${listOf(parts)}.`,
    waiting > 0 && `Un retrait de ${count(waiting)} attend ta réponse.`,
  ]
    .filter(Boolean)
    .join(" ");
}

// ---------------------------------------------------------------------------
// With whom the points move
// ---------------------------------------------------------------------------

export interface PaidSeat {
  userId: string;
  /** What this player paid and did not get back before the start. */
  entry: number;
  /** What the pot gave them. */
  got: number;
}

export interface SettledMatch {
  id: string;
  startedAt: Date;
  seconds: number;
  seats: PaidSeat[];
}

export interface Relation {
  userId: string;
  matches: string[];
  won: number;
  lost: number;
  net: number;
  /** What the others lost to the owner of the file, never more than their entries. */
  took: number;
}

/** Whole parts of `total` by weight; the units left go to the first ones. */
export function share(total: number, weights: number[]): number[] {
  const all = sumOf(weights, (weight) => weight);
  if (all <= 0) return weights.map(() => 0);
  const parts = weights.map((weight) => Math.floor((total * weight) / all));
  let left = total - sumOf(parts, (part) => part);
  return parts.map((part, index) => (weights[index] > 0 && left > 0 ? (left--, part + 1) : part));
}

/**
 * What a winner earned comes from those who lost, in proportion of their
 * loss; what a loser lost went to those who won. `site`: lost while nobody
 * won, the part of the site ate every gain.
 */
export function relationsOf(me: string, matches: SettledMatch[]) {
  const people = new Map<string, Relation>();
  let site = 0;
  let result = 0;
  for (const { id, seats } of matches) {
    const mine = seats.find(({ userId }) => userId === me);
    if (!mine) continue;
    const net = mine.got - mine.entry;
    result += net;
    const others = seats.filter(({ userId }) => userId !== me);
    const nets = others.map(({ got, entry }) => got - entry);
    const against = nets.map((other) => (net > 0 ? Math.max(0, -other) : net < 0 ? Math.max(0, other) : 0));
    const parts = share(Math.abs(net), against);
    const gains = sumOf(seats, ({ got, entry }) => Math.max(0, got - entry));
    if (net !== 0 && against.every((weight) => weight === 0)) site += net;
    others.forEach(({ userId }, index) => {
      const row = people.get(userId) ?? { userId, matches: [], won: 0, lost: 0, net: 0, took: 0 };
      row.matches.push(id);
      if (against[index] > 0) {
        row[net > 0 ? "won" : "lost"] += 1;
        row.net += Math.sign(net) * parts[index];
        if (net > 0) row.took += Math.floor((against[index] * net) / gains);
      }
      people.set(userId, row);
    });
  }
  return { people, site, result };
}

// ---------------------------------------------------------------------------
// Facts to check: never an accusation
// ---------------------------------------------------------------------------

export interface Signal {
  warn: boolean;
  title: string;
  text: string;
  tab: Tab;
  /** The filter of the history. */
  vie?: string;
}

export interface SignalFacts {
  /** Accounts seen on the same connection. */
  linked: { id: string; name: string }[];
  /** Accounts they invited. */
  invited: string[];
  referralPoints: number;
  inviter: { id: string; name: string } | null;
  relations: Map<string, Relation>;
  matches: SettledMatch[];
  names: (id: string) => string;
  /** « 135 000 BIF », null when nothing is asked. */
  asked: string | null;
  bought: boolean;
  /** Where the points come from when nothing was bought. */
  sources: string[];
  reports: { by: string; text: string; open: boolean }[];
}

export function signalsOf(me: string, facts: SignalFacts, now = new Date()): Signal[] {
  const out: Signal[] = [];
  const add = (warn: boolean, title: string, text: string, tab: Tab, vie?: string) => out.push({ warn, title, text, tab, vie });
  const { linked, invited, relations, inviter, reports } = facts;

  if (linked.length) {
    const s = linked.length > 1 ? "s" : "";
    add(
      true,
      `${count(linked.length)} autre${s} compte${s} sur la même connexion`,
      `${listOf(linked.map(({ name }) => name))}. Cela arrive aussi dans une même maison, un cybercafé ou sur le réseau d’un téléphone.`,
      "connexions",
    );
  }

  const won = sumOf(invited, (id) => relations.get(id)?.net ?? 0);
  if (invited.length && won > 0) {
    add(
      true,
      `${points(facts.referralPoints + won)} viennent de ${several(invited.length, "compte")} qu’il a invités`,
      `${count(facts.referralPoints)} de parrainage, et ${count(won)} gagnés contre eux aux parties.`,
      "relations",
    );
  }

  // The habits of two players, over the days « À regarder » reads.
  const recent = facts.matches.filter(({ startedAt }) => now.getTime() - startedAt.getTime() < WATCH.days * DAY_MS);
  const habits = [...relationsOf(me, recent).people.values()].map((row) => {
    const played = recent.filter(({ id }) => row.matches.includes(id)).sort((a, b) => +a.startedAt - +b.startedAt);
    const decided = row.won + row.lost;
    return {
      name: facts.names(row.userId),
      total: played.length,
      quick: played.filter(({ seconds }) => seconds < WATCH.shortSeconds).length,
      /** The most matches in one day and night. */
      burst: Math.max(
        0,
        ...played.map((first) => played.filter(({ startedAt }) => startedAt >= first.startedAt && +startedAt - +first.startedAt < WATCH.duoHours * 3_600_000).length),
      ),
      oneWay: decided >= WATCH.oneWayMatches && Math.max(row.won, row.lost) / decided >= WATCH.oneWayShare,
      winner: row.won > row.lost,
      all: row.won === played.length || row.lost === played.length,
    };
  });
  for (const winner of [true, false]) {
    const duo = habits.filter((habit) => habit.oneWay && habit.winner === winner);
    if (!duo.length) continue;
    const quick = duo.every((habit) => habit.quick === habit.total);
    add(
      true,
      `${count(sumOf(duo, ({ total }) => total))} parties contre ${listOf(duo.map(({ name }) => name))}, ${duo.every(({ all }) => all) ? "" : "presque "}toutes ${winner ? "gagnées" : "perdues"}`,
      `${quick ? "Chaque partie finit en moins d’une minute. " : ""}Un joueur très fort peut aussi ${winner ? "gagner toujours" : "gagner toujours contre lui"}.`,
      "relations",
    );
  }
  const others = habits.filter((habit) => !habit.oneWay);
  for (const { name, burst } of others.filter((habit) => habit.burst >= WATCH.duoMatches)) {
    add(true, `${count(burst)} parties en ${WATCH.duoHours} heures contre ${name}`, "Deux amis peuvent aussi jouer longtemps ensemble.", "relations");
  }
  const short = others.filter((habit) => habit.quick >= WATCH.shortMatches);
  if (short.length) {
    add(
      true,
      `${count(sumOf(short, ({ quick }) => quick))} parties très courtes contre ${listOf(short.map(({ name }) => name))}`,
      "Elles finissent en moins d’une minute. Un joueur peut aussi partir tout de suite.",
      "relations",
    );
  }

  if (facts.asked && !facts.bought) {
    add(true, `Demande ${facts.asked} sans avoir rien acheté`, facts.sources.length ? `Tous ses points viennent ${listOf(facts.sources)}.` : "Regarde d’où viennent ses points.", "points");
  }

  const open = reports.filter((report) => report.open);
  if (open.length) {
    add(true, `${several(open.length, "signalement")} à lire`, open.map(({ by, text }) => `${by} : « ${text} »`).join(" "), "vie", "sig");
  } else if (reports.length) {
    add(false, `Signalé par ${several(new Set(reports.map(({ by }) => by)).size, "joueur")}`, `${listOf([...new Set(reports.map(({ by }) => by))])}. Tout est déjà traité.`, "vie", "sig");
  }

  if (inviter && !linked.some(({ id }) => id === inviter.id)) {
    const row = relations.get(inviter.id);
    add(
      false,
      `Invité par ${inviter.name}`,
      row
        ? `Ils ont joué ${several(row.matches.length, "partie")} payante${row.matches.length > 1 ? "s" : ""} ensemble. Bilan entre eux : ${signedPoints(row.net)}${row.net > 0 ? " pour lui" : row.net < 0 ? " contre lui" : ""}.`
        : "Ils n’ont pas joué de partie payante ensemble.",
      "relations",
    );
  }
  return out;
}

// ---------------------------------------------------------------------------
// The curve
// ---------------------------------------------------------------------------

/** At most `most` lines of a long list, the first and the last included. */
export function thin<T>(rows: T[], most: number): T[] {
  if (rows.length <= most) return rows;
  return Array.from({ length: most }, (_, index) => rows[Math.round((index * (rows.length - 1)) / (most - 1))]);
}

// ---------------------------------------------------------------------------
// The points of an excluded account
// ---------------------------------------------------------------------------

export interface GiveBack {
  userId: string;
  amount: number;
}

/** Who receives what: only the ones chosen, never more than they lost, never more than there is. Null: impossible. */
export function givesOf(balance: number, chosen: string[], owed: GiveBack[]): { gives: GiveBack[]; left: number } | null {
  const gives = owed.filter(({ userId, amount }) => chosen.includes(userId) && amount > 0);
  const left = balance - sumOf(gives, ({ amount }) => amount);
  return gives.length === 0 || left < 0 ? null : { gives, left };
}
