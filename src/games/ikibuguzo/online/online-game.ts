import {
  matchEnd,
  play,
  readRules,
  startPits,
  type Board,
  type Move,
  type Pits,
  type Round,
  type RoundEnd,
  type Side,
} from "../engine";
import { IkibuguzoTable } from "../table";

interface Seated {
  userId: string;
  name: string;
  seat: number;
  side: number;
  ready: boolean;
}

/** What the room sends. Mirrors `server-games/src/games/ikibuguzo/ikibuguzo-state.ts`. */
interface RoomState {
  phase: string;
  hostUserId: string;
  players?: { values(): Iterable<Seated> };
  rules: string;
  accepted?: Iterable<string>;
  stage: string;
  board: string;
  turnSide: number;
  starter: number;
  currentTurn: string;
  turnSecondsLeft: number;
  turns: number;
  withoutCapture: number;
  shown: number;
  lastMove: string;
  ends: string;
  outcomeReason: string;
  winnerUserId: string;
}

/** The part of a Colyseus room used here. */
export interface Wire {
  state: unknown;
  send: (type: string, message?: unknown) => void;
  onMessage: (type: string, callback: (message: { pits?: Pits }) => void) => () => void;
  onStateChange: (callback: () => void) => unknown;
}

/** What the room says, for the screen around the board. */
export interface Live {
  started: boolean;
  over: boolean;
  /** The text to accept, as the room keeps it. */
  rules: string;
  accepted: readonly string[];
  names: readonly [string, string];
  /** The side of the one at this screen; null: they watch. */
  you: Side | null;
  ready: readonly [boolean, boolean];
  /** Who starts the next round. */
  next: Side;
  /** Every round over, even one whose last turn is still being shown. */
  ends: readonly RoundEnd[];
  /** The side of the winner when the other one left. */
  forfeit: Side | null;
}

const asSide = (value: number): Side => (value === 1 ? 1 : 0);

/**
 * A match against someone else. The room decides everything: here we send a
 * pit, and show what the room accepted, one turn after the other.
 */
export class OnlineIkibuguzo extends IkibuguzoTable {
  private room: Wire | null = null;
  private userId = "";
  private linked = true;
  /** What was last shown, as counted by the room; -1: nothing yet. */
  private shown = -1;
  private busy = false;
  /** The preparation this screen has opened. */
  private opened = "";
  /** The last thing the room was told I have seen. */
  private told = -1;
  private ticked = 0;

  private now: Live = {
    started: false,
    over: false,
    rules: "",
    accepted: [],
    names: ["Joueur 1", "Joueur 2"],
    you: null,
    ready: [false, false],
    next: 0,
    ends: [],
    forfeit: null,
  };

  live = () => this.now;

  connect(room: Wire, userId: string) {
    this.room = room;
    this.userId = userId;
    this.forget();
    let here = true;
    // Colyseus gives back a function or an object, depending on the version.
    const off = room.onStateChange(() => here && this.follow());
    const offPrep = room.onMessage("prepState", ({ pits }) => pits && this.takePrep(pits));
    const offRejected = room.onMessage("moveRejected", () => this.follow());
    this.follow();
    return () => {
      here = false;
      if (typeof off === "function") off();
      offPrep();
      offRejected();
      this.stop();
    };
  }

  /** After a cut, everything is read again: messages may be missing. */
  setLinked(linked: boolean) {
    if (linked === this.linked) return;
    this.linked = linked;
    if (linked) this.forget();
    this.follow();
  }

  private forget() {
    this.stop();
    // A turn cut in the middle would never end, and nobody could play.
    this.set({ showing: null, aimed: null, note: null, hand: null, choice: null });
    this.busy = false;
    this.shown = -1;
    this.told = -1;
    this.opened = "";
  }

  acceptRules(rules: string) {
    this.room?.send("acceptRules", { rules });
  }

  nextRound() {
    this.room?.send("nextRound", {});
  }

  /** « Changer encore » */
  changeAgain() {
    if (this.current.phase !== "ready" || this.now.you === null) return;
    this.room?.send("prepChange", {});
    this.set({ phase: "prep", open: true });
  }

  protected prepChanged(pits: Pits) {
    this.room?.send("prep", { pits });
  }

  protected prepDone(pits: Pits) {
    this.room?.send("prepReady", { pits });
    this.set({ phase: "ready" });
  }

  protected moveChosen(move: Move) {
    // Closed until the answer: the next news of the room opens it again.
    this.set({ open: false });
    this.room?.send("sow", move);
  }

  /** Every news of the room comes here. */
  private follow() {
    const state = this.room?.state as RoomState | undefined;
    if (!state?.rules) return;
    this.readLive(state);
    const { you } = this.now;
    this.set({ rules: readRules(JSON.parse(state.rules)), near: you ?? 0 });

    if (state.stage === "prep") this.prepare(state);
    else if (state.board) this.catchUp(state);
    // One left before the lids were opened.
    else if (state.stage === "over") this.set({ phase: "end", open: false, hand: null });
    if (!this.busy) this.count(state);
  }

  private readLive(state: RoomState) {
    const seated = [...(state.players?.values() ?? [])].sort((a, b) => a.seat - b.seat);
    const started = state.stage !== "";
    // One who leaves keeps their name on the board.
    const names: [string, string] = [...this.now.names];
    const ready: [boolean, boolean] = [false, false];
    let you: Side | null = null;
    seated.forEach((player, index) => {
      const side = asSide(started ? player.side : index);
      const me = player.userId === this.userId;
      names[side] = me ? "Toi" : player.name;
      ready[side] = player.ready;
      if (me) you = side;
    });
    const winner = seated.find(({ userId }) => userId === state.winnerUserId);
    this.now = {
      started,
      over: state.stage === "over",
      rules: state.rules,
      accepted: [...(state.accepted ?? [])],
      names,
      you,
      ready,
      next: asSide(1 - state.starter),
      ends: JSON.parse(state.ends),
      forfeit: state.outcomeReason === "forfeit" && winner ? asSide(winner.side) : null,
    };
  }

  /* The preparation ---------------------------------------------------------------- */

  private prepare(state: RoomState) {
    if (this.opened === state.ends) return;
    this.opened = state.ends;
    this.stop();
    this.busy = false;
    this.shown = state.shown;
    this.set({ showing: null, aimed: null, refused: null, hand: null, ends: JSON.parse(state.ends) });
    this.openPrep(this.current.near);
    if (this.now.you === null) {
      this.set({ phase: "ready", open: false, lids: { far: true, near: true } });
      return;
    }
    if (this.now.ready[this.now.you]) this.set({ phase: "ready", open: false });
    // After a reload, what the room has kept for me, and for me only.
    this.room?.send("prepSync", {});
  }

  private takePrep(pits: Pits) {
    const { phase, near, touched } = this.current;
    if ((phase !== "prep" && phase !== "ready") || touched) return;
    this.setBoard(near === 0 ? [pits, startPits()] : [startPits(), pits]);
  }

  /* The turns ------------------------------------------------------------------------ */

  private catchUp(state: RoomState) {
    if (state.shown === this.shown) {
      if (!this.busy) this.settle();
      return;
    }
    const isNext = this.shown >= 0 && state.shown === this.shown + 1;
    const { shown } = state;
    this.shown = shown;
    if (this.busy) this.cutShort();
    const done = () => {
      if (this.shown !== shown) return;
      this.busy = false;
      this.follow();
    };

    const board: Board = JSON.parse(state.board);
    // Just arrived, late, or not looking: the board as it is now.
    if (!isNext || document.hidden) return this.settle();
    if (!state.lastMove) {
      this.busy = true;
      const { near, rules } = this.current;
      this.set({ hand: null, showing: null, last: null });
      return this.reveal(board, asSide(state.starter), near, rules.prep === "libre", done);
    }
    const { round } = this.current;
    const { side, ...move } = JSON.parse(state.lastMove) as Move & { side: Side };
    if (
      round?.side !== side ||
      play(round, move, this.current.rules).round.board.join() !== board.join()
    ) {
      return this.settle();
    }
    this.busy = true;
    this.show(round, move, done);
  }

  /** The room is already further. */
  private cutShort() {
    this.busy = false;
    this.skip();
    this.stop();
    this.set({ lids: { far: false, near: false }, note: null });
  }

  /** The page is hidden, or seen again: a turn is not shown to nobody. */
  look = () => {
    if (document.hidden) this.skip();
    else this.follow();
  };

  /** Nothing moves: the screen says what the room says. */
  private settle() {
    const state = this.room!.state as RoomState;
    const round: Round = {
      board: JSON.parse(state.board),
      side: asSide(state.turnSide),
      turns: state.turns,
      withoutCapture: state.withoutCapture,
    };
    const ends: RoundEnd[] = JSON.parse(state.ends);
    const between = state.stage === "roundEnd" || state.stage === "over";
    const news = between && this.current.phase === "play";
    const mine = state.currentTurn === this.userId;
    const open = !between && mine && this.linked;
    this.set({
      phase: between ? "end" : "play",
      round,
      open,
      ends,
      match: state.stage === "over" ? matchEnd(ends, this.current.rules) : null,
      lids: { far: false, near: false },
      ...(open ? {} : { choice: null }),
    });
    this.setBoard(round.board);
    if (news) this.sayOver(state, ends);
    // Their time starts when they have seen it all, not before.
    if (open && state.stage === "show" && this.told !== state.shown && !document.hidden) {
      this.told = state.shown;
      this.room?.send("shown", { shown: state.shown });
    }
  }

  private sayOver(state: RoomState, ends: RoundEnd[]) {
    const { match } = this.current;
    const { you, forfeit } = this.now;
    const over = state.stage === "over";
    const winner = forfeit ?? (over ? (match?.winner ?? -1) : (ends.at(-1)?.winner ?? -1));
    this.emit({
      type: "over",
      mood:
        winner < 0 ? "even" : you !== null && winner !== you ? "lost" : over ? "match" : "round",
    });
  }

  private count(state: RoomState) {
    const waited = state.stage === "prep" || state.stage === "turn";
    const seconds = waited ? state.turnSecondsLeft : null;
    this.set({ seconds });
    if (this.current.open && seconds && seconds <= 10 && seconds !== this.ticked) {
      this.emit({ type: "tick" });
    }
    this.ticked = seconds ?? 0;
  }
}
