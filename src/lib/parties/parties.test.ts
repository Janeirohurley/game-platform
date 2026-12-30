import { describe, expect, test } from "bun:test";

import type { RoomListing } from "@/lib/realtime/types";
import {
  countWith, filterParties, keepOrder, NO_FILTERS, partiesHref, partiesOf, prepareHref, priceFor,
  readFilters, sortParties, withFilter, type Filters,
} from "./parties";

const NOW = 1_800_000_000_000;
const min = (n: number) => NOW - n * 60_000;
const room = (roomId: string, over: Partial<NonNullable<RoomListing["metadata"]>> = {}): RoomListing => ({
  roomId,
  metadata: {
    gameId: "ludo", gameName: "Ludo", targetPlayers: 4, players: 2, maxPlayers: 6, spectators: 0,
    phase: "waiting", openedAt: min(4), startedAt: 0, ...over,
  },
});
const paid = { stake: 100, unit: "points", split: [70, 30], rakeBps: 1_000 };

const ROOMS = [
  room("attend"),
  room("payante", { ...paid, players: 3, openedAt: min(12), hostCountry: "BI" }),
  room("echecs", { gameId: "chess", targetPlayers: 2, players: 1, ...paid, stake: 500, split: [100], openedAt: min(1) }),
  room("duel", { gameId: "checkers", targetPlayers: 2, players: 1, openedAt: min(2) }),
  room("reprendre", { phase: "playing", players: 3, startedAt: min(21), openedAt: min(40), hostCountry: "RW" }),
  room("payante-commencee", { ...paid, phase: "playing", players: 3, startedAt: min(5), openedAt: min(6) }),
  room("complete", { phase: "ready", players: 4, openedAt: min(3) }),
  room("cachee", { phase: "playing", unit: "hidden", players: 3, startedAt: min(8) }),
  room("finie", { phase: "finished" }),
  room("fermee", { phase: "closed" }),
  room("abandonnee", { players: 0 }),
  room("inconnue", { gameId: "poker" }),
];
const parties = partiesOf(ROOMS);
const see = (over: Partial<Filters>) => filterParties(parties, { ...NO_FILTERS, ...over }, NOW).map(({ id }) => id);

describe("one match, one group", () => {
  test("finished, closed, deserted and unknown ones never show", () => {
    expect(see({ voir: "rejoindre" })).toEqual(["attend", "payante", "echecs", "duel", "reprendre"]);
    expect(see({ voir: "regarder" })).toEqual(["payante-commencee", "complete", "cachee"]);
  });
  test("the money, the price and what is to win", () => {
    const of = (id: string) => parties.find((party) => party.id === id)!;
    expect(of("payante")).toMatchObject({ money: "points", price: 100, gains: [252, 108], since: min(12) });
    expect(of("duel")).toMatchObject({ money: "gratuit", price: 0, gains: [] });
    expect(of("cachee")).toMatchObject({ money: null, price: 0, left: 0 });
    expect(of("reprendre")).toMatchObject({ left: 1, started: true, since: min(21) });
  });
});

describe("the filters", () => {
  test("each one alone, then together", () => {
    expect(see({ jeu: "chess" })).toEqual(["echecs"]);
    expect(see({ monnaie: "gratuit" })).toEqual(["attend", "duel", "reprendre", "complete"]);
    expect(see({ monnaie: "points", prix: "101-1000" })).toEqual(["echecs"]);
    expect(see({ pays: "RW" })).toEqual(["reprendre"]);
    expect(see({ temps: "0-5" })).toEqual(["attend", "echecs", "duel", "complete"]);
    expect(see({ temps: "5-20" })).toEqual(["payante", "payante-commencee", "cachee"]);
    expect(see({ temps: "20-" })).toEqual(["reprendre"]);
    expect(see({ voir: "rejoindre", jeu: "ludo", monnaie: "points", prix: "0-100", pays: "BI", temps: "5-20" })).toEqual(["payante"]);
  });
  test("the number beside a choice is what it would show", () => {
    const filters = { ...NO_FILTERS, monnaie: "points", prix: "101-1000" } as const;
    expect(filterParties(parties, filters, NOW)).toHaveLength(1);
    expect(countWith(parties, filters, NOW, "monnaie", "gratuit")).toBe(4);
    expect(countWith(parties, filters, NOW, "prix", "0-100")).toBe(2);
    expect(withFilter(filters, "jeu", "ludo").prix).toBe("101-1000");
  });
  test("they live in the address, and nonsense is ignored, the old tokens too", () => {
    const filters: Filters = { voir: "rejoindre", jeu: "ludo", monnaie: "points", prix: "0-100", pays: "BI", temps: "0-5", tri: "recent" };
    const href = partiesHref(filters);
    expect(href).toBe("/parties?voir=rejoindre&jeu=ludo&monnaie=points&prix=0-100&pays=BI&temps=0-5&tri=recent");
    expect(readFilters(new URLSearchParams(href.split("?")[1]))).toEqual(filters);
    expect(readFilters(new URLSearchParams("voir=x&jeu=poker&monnaie=or&prix=0-100&pays=ZZ&temps=9&tri=no"))).toEqual(NO_FILTERS);
    expect(readFilters(new URLSearchParams("monnaie=jetons&prix=0-100"))).toEqual(NO_FILTERS);
    expect(partiesHref(NO_FILTERS)).toBe("/parties");
  });
});

describe("the order", () => {
  const ids = (tri: Filters["tri"]) => sortParties(parties, tri).map(({ id }) => id);
  test("nearly full first, the most recent ones to watch", () => {
    expect(ids("libres")).toEqual([
      "payante", "duel", "echecs", "reprendre", "attend", "complete", "payante-commencee", "cachee",
    ]);
  });
  test("points first, then the free ones", () => {
    expect(ids("gain").slice(0, 5)).toEqual(["echecs", "payante", "duel", "attend", "reprendre"]);
    expect(ids("ancien")[0]).toBe("reprendre");
    expect(ids("recent")[0]).toBe("echecs");
  });
  test("a shown card does not move, a new one waits at the end", () => {
    expect(keepOrder(sortParties(parties, "libres"), ["attend", "reprendre", "cachee"]).map(({ id }) => id)).toEqual([
      "attend", "reprendre", "payante", "duel", "echecs", "cachee", "complete", "payante-commencee",
    ]);
  });
});

test("opening a table keeps the choices", () => {
  expect(prepareHref({ jeu: "chess", monnaie: "points", prix: "0-100" })).toBe(
    "/games/chess/prepare?mode=online&monnaie=points&prix=0-100",
  );
  const rules = { min: 10, max: 5_000, quick: [10, 50], rakeBps: 0, buy: null };
  expect(priceFor("0-100", rules)).toBe(50);
  expect(priceFor("0-100", { ...rules, quick: [] })).toBe(100);
  expect(priceFor("1001-", rules)).toBe(1_001);
  expect(priceFor("1001-", { ...rules, max: 500 })).toBeNull();
  expect(priceFor("", rules)).toBeNull();
});
