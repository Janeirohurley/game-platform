import { afterEach, beforeEach, expect, test } from "bun:test";

import { newRound, play, startPits, USUAL_RULES, type Pits, type Round } from "../engine";
import { OnlineIkibuguzo, type Wire } from "./online-game";

const rules = { ...USUAL_RULES, prep: "quatre" as const };
const quiet = { showing: null, hand: null, note: null };
let game: OnlineIkibuguzo;

beforeEach(() => {
  globalThis.document ??= { hidden: false } as Document;
  game = new OnlineIkibuguzo();
});
afterEach(() => game.stop());

/** A room without a server: `tell` changes its state, as a message would. */
function room(more: Record<string, unknown> = {}) {
  const sent: [string, unknown][] = [];
  const listeners: Record<string, (message: { pits?: Pits }) => void> = {};
  let changed = () => {};
  const state = {
    phase: "playing",
    players: new Map([
      ["a", { userId: "a", name: "Aline", seat: 0, side: 0, ready: false }],
      ["b", { userId: "b", name: "Bob", seat: 1, side: 1, ready: false }],
    ]),
    rules: JSON.stringify(rules),
    accepted: [],
    stage: "show",
    board: JSON.stringify([startPits(), startPits()]),
    turnSide: 0,
    starter: 0,
    currentTurn: "a",
    turnSecondsLeft: 0,
    turns: 0,
    withoutCapture: 0,
    shown: 1,
    lastMove: "",
    ends: "[]",
    outcomeReason: "",
    winnerUserId: "",
    ...more,
  };
  const wire: Wire = {
    state,
    send: (type, message) => void sent.push([type, message]),
    onMessage: (type, callback) => {
      listeners[type] = callback;
      return () => {};
    },
    onStateChange: (callback) => {
      changed = callback;
    },
  };
  const tell = (news: Record<string, unknown>) => {
    Object.assign(state, news);
    changed();
  };
  let round: Round = newRound(startPits(), startPits(), 0);
  /** The room accepts a move. */
  const sown = (pit: number) => {
    const { side } = round;
    round = play(round, { pit }, rules).round;
    tell({
      board: JSON.stringify(round.board),
      turnSide: round.side,
      currentTurn: round.side ? "b" : "a",
      turns: round.turns,
      shown: state.shown + 1,
      lastMove: JSON.stringify({ side, pit }),
      stage: "show",
    });
    return round.board;
  };
  return { wire, sent, tell, sown, state, prepState: (pits: Pits) => listeners.prepState({ pits }) };
}

test("a move only leaves when it is my turn, and the board waits for the room", () => {
  const { wire, sent } = room();
  game.connect(wire, "a");
  expect(sent).toEqual([["shown", { shown: 1 }]]);
  game.touch(0, 8);
  game.touch(0, 8);
  expect(sent.at(-1)).toEqual(["sow", { pit: 8 }]);
  expect(game.board()).toEqual([startPits(), startPits()]);
  expect(game.view().open).toBe(false);
});

test("the turn of the other is shown, then it is my time", () => {
  const { wire, sent, sown } = room();
  game.connect(wire, "b");
  const board = sown(8);
  expect(game.view().showing).toBe(0);
  expect(sent).toEqual([]);
  game.skip();
  expect(game.board()).toEqual(board);
  expect(game.view()).toMatchObject({ ...quiet, open: true });
  expect(sent).toEqual([["shown", { shown: 2 }]]);
});

test("a cut in the middle of a turn never blocks the board", () => {
  const { wire, sent, sown } = room();
  game.connect(wire, "b");
  const board = sown(8);
  game.setLinked(false);
  expect(game.view().open).toBe(false);
  game.setLinked(true);
  expect(game.board()).toEqual(board);
  expect(game.view()).toMatchObject({ ...quiet, open: true, phase: "play" });
  expect(sent).toEqual([["shown", { shown: 2 }]]);
});

test("two turns at once: the screen catches up", () => {
  const { wire, sown } = room();
  game.connect(wire, "b");
  sown(8);
  const board = sown(8);
  game.skip();
  expect(game.board()).toEqual(board);
  expect(game.view()).toMatchObject(quiet);
});

test("my own preparation comes back after a reload, never the other one", () => {
  const { wire, sent, prepState } = room({
    rules: JSON.stringify(USUAL_RULES),
    stage: "prep",
    board: "",
    currentTurn: "",
  });
  game.connect(wire, "b");
  expect(sent).toEqual([["prepSync", {}]]);
  const mine = [30, 2, ...Array<number>(14).fill(0)];
  prepState(mine);
  expect(game.board()).toEqual([startPits(), mine]);
  expect(game.view().lids).toEqual({ far: true, near: false });
  game.ready();
  expect(sent.at(-1)).toEqual(["prepReady", { pits: mine }]);
  game.changeAgain();
  expect(game.view()).toMatchObject({ phase: "prep", open: true });
});

test("one who watches sees two lids, and can touch nothing", () => {
  const { wire, sent } = room({ rules: JSON.stringify(USUAL_RULES), stage: "prep", board: "" });
  game.connect(wire, "c");
  expect(game.view()).toMatchObject({ open: false, lids: { far: true, near: true } });
  game.arrange("random");
  game.ready();
  expect(sent).toEqual([]);
});

test("the end is known at once, and shown after the last turn", () => {
  const { wire, tell, sown } = room();
  game.connect(wire, "b");
  sown(8);
  tell({
    stage: "over",
    currentTurn: "",
    ends: JSON.stringify([
      { winner: 1, reason: "time", turns: 3 },
      { winner: 1, reason: "empty", turns: 1 },
    ]),
  });
  expect(game.live()).toMatchObject({ over: true });
  expect(game.live().ends).toHaveLength(2);
  expect(game.view().phase).not.toBe("end");
  game.skip();
  expect(game.view()).toMatchObject({ phase: "end", match: { winner: 1, reason: "rounds" } });
});
