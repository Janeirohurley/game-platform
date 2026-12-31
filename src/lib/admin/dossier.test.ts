import { describe, expect, test } from "bun:test";

import {
  briefOf,
  checkOf,
  fallOf,
  givesOf,
  readPeriod,
  relationsOf,
  share,
  signalsOf,
  sumCats,
  type SettledMatch,
  type SignalFacts,
} from "./dossier";

const at = (text: string) => new Date(`2026-12-${text}:00Z`);
const match = (id: string, day: string, seats: [string, number, number][], seconds = 600): SettledMatch => ({
  id,
  startedAt: at(day),
  seconds,
  seats: seats.map(([userId, entry, got]) => ({ userId, entry, got })),
});
const net = (matches: SettledMatch[], me: string) => {
  const { people, site, result } = relationsOf(me, matches);
  const rows = [...people.values()];
  expect(rows.reduce((sum, row) => sum + row.net, 0) + site).toBe(result);
  return Object.fromEntries(rows.map((row) => [row.userId, row.net]));
};

describe("with whom the points move", () => {
  test("the gain is shared between those who lost, to the point", () => {
    const four = [match("1", "06T17:40", [["me", 100, 360], ["a", 100, 0], ["b", 100, 0], ["c", 100, 0]])];
    expect(net(four, "me")).toEqual({ a: 87, b: 87, c: 86 });
    expect(net(four, "a")).toEqual({ me: -100, b: 0, c: 0 });
  });

  test("two winners share the loss by what they earned", () => {
    const seats: [string, number, number][] = [["first", 100, 252], ["second", 100, 108], ["me", 100, 0], ["x", 100, 0]];
    expect(net([match("1", "06T17:40", seats)], "me")).toEqual({ first: -95, second: -5, x: 0 });
    expect(net([match("1", "06T17:40", seats)], "second")).toEqual({ first: 0, me: 4, x: 4 });
  });

  test("draws, and matches where only the site earned", () => {
    expect(net([match("1", "06T17:40", [["me", 50, 50], ["a", 50, 50]])], "me")).toEqual({ a: 0 });
    const { site, people } = relationsOf("me", [match("1", "06T17:40", [["me", 100, 90], ["a", 100, 90]])]);
    expect(site).toBe(-10);
    expect(people.get("a")).toMatchObject({ net: 0, won: 0, lost: 0 });
  });

  test("what can be given back is never more than the entry", () => {
    const seats: [string, number, number][] = [["me", 100, 252], ["second", 100, 108], ["a", 100, 0], ["b", 100, 0]];
    const { people } = relationsOf("me", [match("1", "06T17:40", seats)]);
    expect(people.get("a")!.took).toBe(95);
    expect(people.get("second")!.took).toBe(0);
    const duel = relationsOf("me", [match("1", "06T17:40", [["me", 40, 72], ["a", 40, 0]])]);
    expect(duel.people.get("a")).toMatchObject({ took: 40, net: 32 });
  });

  test("a share never loses nor makes a point", () => {
    for (const total of [1, 7, 100, 999]) {
      const parts = share(total, [3, 0, 5, 1]);
      expect(parts.reduce((sum, part) => sum + part, 0)).toBe(total);
      expect(parts[1]).toBe(0);
    }
  });
});

test("from zero to the balance, and the check which says the gap", () => {
  const totals = { sale: { count: 2, sum: 1500 }, win: { count: 1, sum: 180 }, stake: { count: 3, sum: -300 } };
  const { steps } = fallOf({ open: 0, close: 1380, totals });
  expect(steps.map(({ cat, start, end }) => [cat, start, end])).toEqual([["sale", 0, 1500], ["win", 1500, 1680], ["stake", 1680, 1380]]);
  const figures = { open: 0, close: 1380, ledger: 1380, added: 1680, taken: 300, count: 6, totals };
  expect(checkOf(figures, { name: "depuis le début" })).toEqual({
    gap: 0,
    text: "Le compte est juste : 1\u00a0680 entrés, 300 sortis, donc 1\u00a0380. 6 mouvements depuis le début.",
  });
  expect(checkOf({ ...figures, ledger: 1370 }, { name: "x" })).toMatchObject({ gap: -10 });
  expect(checkOf({ ...figures, close: 1390 }, { name: "x" }).text).toStartWith("Il y a un écart de +10");
});

test("one sentence, true for each kind of account", () => {
  const base = { name: "Kevin", inPlay: 0, waiting: 0, bought: null };
  expect(briefOf({ ...base, totals: {} })).toBe("Kevin n’a rien acheté.");
  expect(
    briefOf({
      ...base,
      bought: "50\u00a0000 BIF",
      inPlay: 100,
      waiting: 200,
      totals: {
        sale: { count: 1, sum: 500 },
        gift: { count: 1, sum: 300 },
        stake: { count: 2, sum: -200 },
        win: { count: 1, sum: 180 },
        wd: { count: 2, sum: -500 },
        wdback: { count: 1, sum: 100 },
      },
    }),
  ).toBe("Kevin a acheté 500 points pour 50\u00a0000 BIF. Au total : 300 offerts, 80 gagnés aux parties et 200 retirés. Un retrait de 200 attend ta réponse.");
  expect(sumCats({ sale: { count: 1, sum: 5 } }, "sale", "wd")).toBe(5);
});

test("the days are the ones of Burundi", () => {
  const now = new Date("2026-12-31T22:30:00Z"); // 1 January, 00:30 there
  expect(readPeriod("mois", "", "", now)).toMatchObject({ from: new Date("2026-12-31T22:00:00Z"), name: "en janvier" });
  const chosen = readPeriod("dates", "2026-12-20", "2026-12-20", now);
  expect(+chosen.before! - +chosen.from!).toBe(86_400_000);
  expect(readPeriod("dates", "2026-99-99", "x", now)).toMatchObject({ from: null, before: null });
  expect(readPeriod(undefined, "", "", now).name).toBe("depuis le début");
});

describe("facts to check", () => {
  const names: Record<string, string> = { z4: "zed_04", z5: "zed_05", eric: "Eric" };
  const facts = (matches: SettledMatch[], more: Partial<SignalFacts> = {}): SignalFacts => ({
    linked: [],
    invited: [],
    referralPoints: 0,
    inviter: null,
    relations: relationsOf("me", matches).people,
    matches,
    names: (id) => names[id],
    asked: null,
    bought: true,
    sources: [],
    reports: [],
    ...more,
  });
  const now = at("31T12:00");
  const five = (other: string, day: string, seconds: number) =>
    [0, 1, 2, 3, 4].map((minute) => match(`${other}${minute}`, `${day}T21:0${minute}`, [["me", 40, 72], [other, 40, 0]], seconds));

  test("nothing strange, nothing said", () => {
    expect(signalsOf("me", facts([match("1", "20T10:00", [["me", 10, 18], ["eric", 10, 0]])]), now)).toEqual([]);
  });

  test("always the same winner, very short matches, points of invited accounts", () => {
    const matches = [...five("z4", "18", 40), ...five("z5", "19", 40)];
    const found = signalsOf("me", facts(matches, { invited: ["z4", "z5"], referralPoints: 400, asked: "135 000 BIF", bought: false, sources: ["du parrainage", "des parties"] }), now);
    expect(found.map(({ title }) => title)).toEqual([
      "720 points viennent de 2 comptes qu’il a invités",
      "10 parties contre zed_04 et zed_05, toutes gagnées",
      "Demande 135 000 BIF sans avoir rien acheté",
    ]);
    expect(found[1].text).toBe("Chaque partie finit en moins d’une minute. Un joueur très fort peut aussi gagner toujours.");
    expect(found[2].text).toBe("Tous ses points viennent du parrainage et des parties.");
    // The habits are read over 30 days only.
    expect(signalsOf("me", facts(matches), new Date("2027-03-01"))).toEqual([]);
  });

  test("reports to read, then handled", () => {
    const report = { by: "Eric", text: "Triche", open: true };
    expect(signalsOf("me", facts([], { reports: [report] }), now)[0]).toMatchObject({ warn: true, title: "1 signalement à lire", vie: "sig" });
    expect(signalsOf("me", facts([], { reports: [{ ...report, open: false }] }), now)[0]).toMatchObject({ warn: false, title: "Signalé par 1 joueur" });
  });
});

test("giving points back: never more than there is", () => {
  const owed = [{ userId: "a", amount: 100 }, { userId: "b", amount: 60 }];
  expect(givesOf(150, ["a"], owed)).toEqual({ gives: [owed[0]], left: 50 });
  expect(givesOf(150, ["a", "b"], owed)).toBeNull();
  expect(givesOf(150, [], owed)).toBeNull();
  expect(givesOf(150, ["stranger"], owed)).toBeNull();
});
