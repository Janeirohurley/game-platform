import {
  isPlayable,
  isPrep,
  otherSide,
  play,
  randomPrep,
  RHYTHM,
  rhythmOf,
  startPits,
  USUAL_RULES,
  type Board,
  type MatchEnd,
  type Move,
  type Pits,
  type Round,
  type RoundEnd,
  type Rules,
  type Side,
  type Turn,
} from "./engine";

/** The 64 pebbles are the same all along: a pit is the list of its pebbles. */
type Pebbles = number[][];

export type Phase =
  /** Online, before the match. */
  | "wait"
  | "prep"
  /** Online, ready before the other. */
  | "ready"
  /** Same screen: the device changes hands. */
  | "pass"
  | "reveal"
  | "play"
  | "end";

/** What the player who plays is told, when it is not the usual text. */
export type Note =
  | { type: "starts"; side: Side; drawn: boolean }
  | { type: "refused"; lone: boolean }
  | { type: "sow"; count: number }
  | { type: "relay"; rank: number; count: number }
  | { type: "capture"; count: number; sum: number };

export interface View {
  rules: Rules;
  phase: Phase;
  /** The side at the bottom of the screen. */
  near: Side;
  /** Can the one at this screen touch the pits? */
  open: boolean;
  pebbles: [Pebbles, Pebbles];
  /** The pebbles in the hand, above a pit. */
  hand: { ids: number[]; side: Side; pit: number } | null;
  /** Milliseconds a pebble takes to reach a pit, or the hand. */
  pace: { pit: number; hand: number };
  /** The lids, over the side of the other and over the near one. */
  lids: { far: boolean; near: boolean };
  /** Preparation: put all, or one at each touch. */
  oneByOne: boolean;
  touched: boolean;
  round: Round | null;
  choice: number | null;
  refused: number | null;
  /** The two pits about to be taken, on the side of `otherSide`. */
  aimed: { side: Side; pits: readonly number[] } | null;
  note: Note | null;
  /** Whose turn is being shown. */
  showing: Side | null;
  last: { side: Side; pit: number; captured: number } | null;
  seconds: number | null;
  ends: RoundEnd[];
  match: MatchEnd | null;
}

/** For the effects and the sounds. The game is the same without them. */
export type TableEvent =
  | { type: "lift" | "choose" | "refuse"; side: Side; pit: number; ids: number[] }
  | { type: "drop"; side: Side; pit: number; id: number; under: number }
  | { type: "pour"; side: Side; pit: number; ids: number[] }
  | { type: "sow"; side: Side; pit: number; count: number }
  | { type: "relay"; side: Side; pit: number; rank: number }
  /** `from`: the pits taken and how many pebbles each held. */
  | { type: "capture"; side: Side; pit: number; from: { pit: number; count: number }[] }
  | { type: "stop"; side: Side; pit: number }
  /** « Voir la fin »: one effect for the whole turn. */
  | { type: "skipped"; side: Side; pit: number; captured: number }
  | { type: "arrange"; side: Side }
  | { type: "ready" | "lid" | "tick" }
  | { type: "reveal"; side: Side; starter: Side }
  | { type: "over"; mood: "round" | "match" | "lost" | "even" };

interface Film {
  gestures: { at: number; run: () => void }[];
  next: number;
  move: Move;
  side: Side;
  captured: number;
  done: () => void;
}

const PREP_PACE = { pit: 300, hand: 250 };
const counts = (pebbles: Pebbles): Pits => pebbles.map(({ length }) => length);
const deal = (pits: Pits, first: number): Pebbles => {
  let id = first;
  return pits.map((count) => Array.from({ length: count }, () => id++));
};

/**
 * What the board shows and what can be touched, in a game on this device as
 * online. Nothing here knows the screen: `components` draw the view, and play
 * the events.
 */
export abstract class IkibuguzoTable {
  private listeners = new Set<() => void>();
  private watchers = new Set<(event: TableEvent) => void>();
  private timers = new Set<ReturnType<typeof setTimeout>>();
  private film: Film | null = null;
  /** The whole turn at once: « Voir la fin », or fewer movements asked. */
  private hushed = false;
  private paused = false;
  private held: (() => void)[] = [];
  /** Where the pebbles in the hand came from. */
  private handFrom = 0;
  private handUsed = false;
  private still = false;

  protected current: View = {
    rules: USUAL_RULES,
    phase: "wait",
    near: 0,
    open: false,
    pebbles: [deal(startPits(), 0), deal(startPits(), 32)],
    hand: null,
    pace: { pit: 0, hand: 0 },
    lids: { far: true, near: false },
    oneByOne: false,
    touched: false,
    round: null,
    choice: null,
    refused: null,
    aimed: null,
    note: null,
    showing: null,
    last: null,
    seconds: null,
    ends: [],
    match: null,
  };

  view = () => this.current;

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  };

  watch = (watcher: (event: TableEvent) => void) => {
    this.watchers.add(watcher);
    return () => void this.watchers.delete(watcher);
  };

  protected set(patch: Partial<View>) {
    this.current = { ...this.current, ...patch };
    if (!this.hushed) this.listeners.forEach((listener) => listener());
  }

  protected emit(event: TableEvent) {
    if (!this.hushed) this.watchers.forEach((watcher) => watcher(event));
  }

  /* Time ------------------------------------------------------------------- */

  /** Like `setTimeout`, but waits for the end of the pause. */
  protected later(run: () => void, ms: number) {
    const timer = setTimeout(() => {
      this.timers.delete(timer);
      if (this.paused) this.held.push(run);
      else run();
    }, ms);
    this.timers.add(timer);
  }

  /** Forgets everything that was about to happen. */
  stop() {
    this.timers.forEach(clearTimeout);
    this.timers.clear();
    this.held = [];
    this.film = null;
  }

  setPaused(paused: boolean) {
    this.paused = paused;
    if (paused) return;
    const held = this.held;
    this.held = [];
    held.forEach((run) => run());
  }

  /** The device asks for fewer movements: a turn shows its result at once. */
  setStill(still: boolean) {
    this.still = still;
  }

  /* The board ---------------------------------------------------------------- */

  board = (): Board => {
    const [first, second] = this.current.pebbles;
    return [counts(first), counts(second)];
  };

  protected setBoard(board: Board, pace = 0) {
    const now = this.board();
    if (now.join() === board.join() && !this.current.hand) return;
    this.set({
      pebbles: [deal(board[0], 0), deal(board[1], board[0].reduce((a, b) => a + b, 0))],
      hand: null,
      pace: { pit: pace, hand: pace },
    });
  }

  private changePits(side: Side, change: (pits: Pebbles) => void): [Pebbles, Pebbles] {
    const pits = [...this.current.pebbles[side]];
    change(pits);
    return side === 0
      ? [pits, this.current.pebbles[1]]
      : [this.current.pebbles[0], pits];
  }

  private lift(side: Side, pit: number, pace: number) {
    const ids = this.current.pebbles[side][pit];
    this.set({
      pebbles: this.changePits(side, (pits) => (pits[pit] = [])),
      hand: { ids, side, pit },
      pace: { pit: 190, hand: pace },
    });
    return ids;
  }

  /** The last `count` pebbles of the hand go in a pit. */
  private drop(pit: number, count = 1, pace = { pit: 190, hand: 160 }) {
    const { hand, pebbles } = this.current;
    if (!hand) return;
    const { side } = hand;
    const ids = hand.ids.slice(0, -count);
    const dropped = hand.ids.slice(-count);
    const under = pebbles[side][pit].length;
    this.set({
      pebbles: this.changePits(side, (pits) => (pits[pit] = [...pits[pit], ...dropped])),
      hand: ids.length ? { ids, side, pit } : null,
      pace,
    });
    if (count === 1) this.emit({ type: "drop", side, pit, id: dropped[0], under });
    else this.emit({ type: "pour", side, pit, ids: dropped });
  }

  /* The preparation ------------------------------------------------------------ */

  /** The pebbles of `side` can be arranged; those of the other stay hidden. */
  protected openPrep(side: Side, pits: Pits = startPits()) {
    this.set({
      phase: "prep",
      near: side,
      open: true,
      lids: { far: true, near: false },
      touched: false,
      round: null,
      choice: null,
      last: null,
      note: null,
    });
    // Under the lid there is nothing to find, even for a curious one.
    this.setBoard(side === 0 ? [pits, startPits()] : [startPits(), pits]);
  }

  private touchPrep(pit: number) {
    const { near, hand, pebbles, oneByOne } = this.current;
    this.set({ touched: true });
    if (!hand) {
      if (!pebbles[near][pit].length) return;
      this.handFrom = pit;
      this.handUsed = false;
      const ids = this.lift(near, pit, PREP_PACE.hand);
      this.emit({ type: "lift", side: near, pit, ids });
      return;
    }
    // Back where they come from, untouched: all of them.
    const all = !oneByOne || (pit === this.handFrom && !this.handUsed);
    this.handUsed = true;
    this.drop(pit, all ? hand.ids.length : 1, PREP_PACE);
    if (!this.current.hand) this.prepChanged(this.board()[near]);
  }

  arrange(how: "front" | "everywhere" | "random") {
    if (this.current.phase !== "prep") return;
    const { near } = this.current;
    const pits =
      how === "front" ? startPits() : how === "random" ? randomPrep() : Array<number>(16).fill(2);
    const ids = this.current.pebbles[near].flat().concat(this.current.hand?.ids ?? []);
    this.set({
      pebbles: this.changePits(near, (old) =>
        pits.forEach((count, pit) => (old[pit] = ids.splice(0, count))),
      ),
      hand: null,
      touched: true,
      pace: { pit: 350, hand: 250 },
    });
    this.emit({ type: "arrange", side: near });
    this.prepChanged(this.board()[near]);
  }

  setOneByOne(oneByOne: boolean) {
    this.set({ oneByOne });
  }

  /** The pebbles still in the hand go back where they were. */
  ready() {
    const { phase, near } = this.current;
    if (phase !== "prep") return;
    if (this.current.hand) this.drop(this.handFrom, this.current.hand.ids.length, PREP_PACE);
    const pits = this.board()[near];
    if (!isPrep(pits)) return;
    this.set({ open: false });
    this.emit({ type: "ready" });
    this.prepDone(pits);
  }

  protected abstract prepChanged(pits: Pits): void;
  protected abstract prepDone(pits: Pits): void;

  /** The lids go away, then the first player starts. */
  protected reveal(board: Board, side: Side, near: Side, hidden: boolean, then: () => void) {
    this.set({
      phase: "reveal",
      open: false,
      near,
      seconds: null,
      round: { board, side, turns: 0, withoutCapture: 0 },
      lids: { far: hidden, near: this.current.lids.near && hidden },
      note: { type: "starts", side, drawn: this.current.ends.length === 0 },
    });
    this.setBoard(board);
    if (hidden) {
      this.later(() => {
        this.set({ lids: { far: false, near: false } });
        this.emit({ type: "lid" });
      }, 60);
      this.later(
        () => this.emit({ type: "reveal", side: otherSide(this.current.near), starter: side }),
        560,
      );
    }
    this.later(() => {
      this.set({ note: null });
      then();
    }, hidden ? REVEAL_MS : REVEAL_MS - 1_000);
  }

  /* A turn ------------------------------------------------------------------- */

  touch(side: Side, pit: number) {
    const { phase, open, near, round, rules, choice, showing, pebbles } = this.current;
    if (!open || showing !== null) return;
    if (phase === "prep") {
      if (side === near) this.touchPrep(pit);
      return;
    }
    if (phase !== "play" || !round || side !== round.side) return;
    const ids = pebbles[side][pit];
    if (!isPlayable(round.board[side], pit, rules)) {
      this.set({ choice: null, refused: pit, note: { type: "refused", lone: ids.length > 0 } });
      this.emit({ type: "refuse", side, pit, ids });
      const { note } = this.current;
      this.later(() => {
        if (this.current.note === note) this.set({ refused: null, note: null });
      }, 1_500);
      return;
    }
    this.set({ refused: null, note: null });
    if (choice === pit) return this.sow();
    this.set({ choice: pit });
    this.emit({ type: "choose", side, pit, ids });
  }

  /** Escape. */
  dropChoice() {
    if (this.current.choice !== null) this.set({ choice: null });
  }

  sow() {
    const { choice, open, phase, showing } = this.current;
    if (choice === null || !open || phase !== "play" || showing !== null) return;
    this.moveChosen({ pit: choice });
  }

  protected abstract moveChosen(move: Move): void;

  /**
   * Shows a turn already known, one gesture after the other. A slow device
   * waits instead of catching up: the speed stays the same.
   */
  protected show(round: Round, move: Move, done: (after: Round) => void) {
    const { side } = round;
    const { turn, round: after } = play(round, move, this.current.rules);
    this.set({ choice: null, refused: null, open: false, showing: side, round });
    this.setBoard(round.board);
    const film: Film = {
      gestures: this.gesturesOf(turn, move, side),
      next: 0,
      move,
      side,
      captured: turn.captured,
      done: () => {
        this.film = null;
        this.set({
          round: after,
          showing: null,
          aimed: null,
          note: null,
          last: { side, pit: move.pit, captured: turn.captured },
        });
        this.setBoard(after.board, 200);
        done(after);
      },
    };
    this.film = film;
    if (!this.still) return this.run(film, 0);
    // Fewer movements: the result at once, and the time to see it.
    this.rush(film);
    this.later(() => this.film === film && film.done(), 900);
  }

  private run(film: Film, late: number) {
    if (this.film !== film) return;
    const gesture = film.gestures[film.next];
    const before = film.gestures[film.next - 1]?.at ?? 0;
    const wait = Math.max(0, gesture.at - before - late);
    const due = performance.now() + wait;
    this.later(() => {
      if (this.film !== film) return;
      film.next += 1;
      gesture.run();
      if (film.next === film.gestures.length) film.done();
      else this.run(film, Math.min(40, performance.now() - due));
    }, wait);
  }

  private rush(film: Film) {
    this.hushed = true;
    try {
      while (film.next < film.gestures.length) film.gestures[film.next++].run();
    } finally {
      this.hushed = false;
    }
    this.set({});
    const { side, move, captured } = film;
    this.emit({ type: "skipped", side, pit: move.pit, captured });
  }

  /** « Voir la fin » */
  skip() {
    const { film } = this;
    if (!film) return;
    if (film.next < film.gestures.length) this.rush(film);
    film.done();
  }

  private gesturesOf(turn: Turn, move: Move, side: Side): Film["gestures"] {
    const rival = otherSide(side);
    const { times, duration } = rhythmOf(turn.steps);
    const gestures: Film["gestures"] = [];
    const add = (at: number, run: () => void) => gestures.push({ at, run });
    let rank = 0;
    let sum = 0;

    add(0, () => {
      const { length: count } = this.lift(side, move.pit, 220);
      this.set({ note: { type: "sow", count } });
      this.emit({ type: "sow", side, pit: move.pit, count });
    });
    turn.steps.forEach((step, index) => {
      const at = times[index];
      if (step.type === "sow") {
        step.to.forEach((pit, k) => add(at + k * RHYTHM.pebble, () => this.drop(pit)));
      } else if (step.type === "relay") {
        add(at + RHYTHM.relay * 0.35, () => {
          this.lift(side, step.pit, 200);
          rank += 1;
          if (!sum) this.set({ note: { type: "relay", rank, count: step.hand } });
          this.emit({ type: "relay", side, pit: step.pit, rank });
        });
      } else if (step.type === "capture") {
        add(at, () => {
          sum += step.hand;
          this.set({
            aimed: { side: rival, pits: step.taken },
            note: { type: "capture", count: step.hand, sum },
          });
        });
        add(at + RHYTHM.capture * 0.45, () => {
          const from = step.taken.map((pit) => ({
            pit,
            count: this.current.pebbles[rival][pit].length,
          }));
          const ids = step.taken.flatMap((pit) => this.current.pebbles[rival][pit]);
          this.set({
            pebbles: this.changePits(rival, (pits) => step.taken.forEach((pit) => (pits[pit] = []))),
            hand: { ids, side, pit: move.pit },
            pace: { pit: 190, hand: 420 },
            aimed: null,
          });
          this.emit({ type: "capture", side, pit: move.pit, from });
        });
      } else {
        add(duration, () => this.emit({ type: "stop", side, pit: step.pit }));
      }
    });
    return gestures;
  }
}

/** From the lid to the first turn. The server waits as long. */
export const REVEAL_MS = 2_300;
