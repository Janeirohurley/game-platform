import { describe, expect, test } from "bun:test";

import { friendProgress, type FriendMatch, type OpponentBlock } from "./rules";

const match = (id: string, ...opponents: (string | [string, OpponentBlock])[]): FriendMatch => ({
  id,
  leftEarly: false,
  opponents: opponents.map((who) => {
    const [name, block] = typeof who === "string" ? [who, null] : who;
    return { id: name, name, block };
  }),
});
const counted = (...matches: FriendMatch[]) =>
  friendProgress(matches).counted.map(({ matchId, opponent }) => `${matchId}:${opponent}`);
const reasons = (...matches: FriendMatch[]) =>
  friendProgress(matches).refused.map(({ reason }) => reason);

describe("friendProgress", () => {
  test("three matches against three players count", () => {
    expect(counted(match("1", "X"), match("2", "Y"), match("3", "Z"))).toEqual(["1:X", "2:Y", "3:Z"]);
  });

  test("the same player counts once", () => {
    const same = [match("1", "X"), match("2", "X"), match("3", "X")];
    expect(counted(...same)).toEqual(["1:X"]);
    expect(reasons(...same)).toEqual(["same-player", "same-player"]);
  });

  test("an opponent is handed over when that lets one more match count", () => {
    // Both orders: the first opponent found would give 1.
    expect(counted(match("1", "X", "Y"), match("2", "X"))).toEqual(["1:Y", "2:X"]);
    expect(counted(match("1", "X"), match("2", "X", "Y"))).toEqual(["1:X", "2:Y"]);
    expect(counted(match("1", "X", "Y"), match("2", "X", "Z"), match("3", "X")).length).toBe(3);
  });

  test("a match with four players counts for one opponent", () => {
    expect(counted(match("1", "X", "Y", "Z")).length).toBe(1);
  });

  test("inviter, other guests, bots, visitors and banned players do not count", () => {
    const blocks = ["inviter", "invited", "bot", "guest", "banned"] as const;
    const matches = blocks.map((block) => match(block, ["X", block]));
    expect(counted(...matches)).toEqual([]);
    expect(reasons(...matches)).toEqual([...blocks]);
  });

  test("a valid opponent at the table is enough", () => {
    expect(counted(match("1", ["P", "inviter"], "X"))).toEqual(["1:X"]);
  });

  test("a match left early or played alone does not count", () => {
    expect(reasons({ ...match("1", "X"), leftEarly: true }, match("2"))).toEqual(["left", "alone"]);
  });

  test("it stops at three", () => {
    const many = friendProgress(["A", "B", "C", "D", "E"].map((name) => match(name, name)));
    expect(many.counted.length).toBe(3);
    expect(many.refused).toEqual([]);
  });
});
