import { chooseMove, type Level } from "../computer";
import {
  matchEnd,
  newRound,
  otherSide,
  randomPrep,
  roundEnd,
  startPits,
  type Move,
  type Pits,
  type Round,
  type Rules,
  type Side,
} from "../engine";
import { IkibuguzoTable } from "../table";

/** A match on this device: against the computer, or two on one screen. */
export class LocalIkibuguzo extends IkibuguzoTable {
  private level: Level | null = null;
  private preps: [Pits, Pits] = [startPits(), startPits()];
  private first: Side = 0;

  /** `level` null: two players. */
  start(rules: Rules, level: Level | null) {
    this.level = level;
    this.set({ rules });
    this.first = Math.random() < 0.5 ? 0 : 1;
    this.restart();
  }

  /** « Rejouer »: the other one starts. */
  restart() {
    this.first = otherSide(this.first);
    this.set({ ends: [], match: null });
    this.nextRound();
  }

  starter = (): Side => (this.current.ends.length % 2 ? otherSide(this.first) : this.first);

  nextRound() {
    this.stop();
    this.set({ showing: null, aimed: null, refused: null, hand: null });
    if (this.current.rules.prep === "quatre") {
      this.preps = [startPits(), startPits()];
      this.set({ last: null, choice: null });
      return this.begin(false);
    }
    if (this.level) this.preps[1] = randomPrep();
    this.prepare(0);
  }

  private prepare(side: Side) {
    this.openPrep(side);
    this.countDown(this.current.rules.temps);
  }

  private countDown(seconds: number) {
    this.set({ seconds });
    this.later(() => {
      if (this.current.phase !== "prep") return;
      if (seconds <= 1) return this.ready();
      this.countDown(seconds - 1);
      if (seconds <= 11) this.emit({ type: "tick" });
    }, 1_000);
  }

  protected prepChanged() {}

  protected prepDone(pits: Pits) {
    const { near } = this.current;
    this.stop();
    this.preps[near] = pits;
    this.set({ seconds: null });
    if (this.level || near === 1) return this.begin(true);
    this.set({ phase: "pass" });
    // Before the device changes hands, nothing of the first one is left.
    this.setBoard([startPits(), startPits()]);
  }

  /** « C’est moi, Joueur 2 » */
  takeDevice() {
    if (this.current.phase === "pass") this.prepare(1);
  }

  private begin(hidden: boolean) {
    this.reveal([...this.preps], this.starter(), 0, hidden, () => {
      const { round } = this.current;
      if (round) this.next(newRound(...round.board, round.side));
    });
  }

  private next(round: Round) {
    const end = roundEnd(round, this.current.rules);
    if (end) {
      const ends = [...this.current.ends, end];
      const match = matchEnd(ends, this.current.rules);
      this.set({ phase: "end", round, open: false, ends, match });
      const winner = (match ?? end).winner;
      const mine = this.level ? winner === 0 : winner >= 0;
      this.emit({
        type: "over",
        mood: mine ? (match ? "match" : "round") : winner < 0 ? "even" : "lost",
      });
      return;
    }
    const computer = this.level !== null && round.side === 1;
    this.set({ phase: "play", round, open: !computer });
    if (computer) {
      this.later(() => {
        const move = chooseMove(round.board[1], round.board[0], this.current.rules, this.level!);
        if (move) this.moveChosen(move);
      }, 1_100);
    }
  }

  protected moveChosen(move: Move) {
    const { round } = this.current;
    if (round) this.show(round, move, (after) => this.next(after));
  }
}
