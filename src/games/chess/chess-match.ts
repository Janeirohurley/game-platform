/**
 * One chess match, whatever draws it: the position, the piece in hand, the
 * computer, and what is sent to the room. The view from above and the 3D
 * scene only show `view()` and call `touch()`, so that changing the view
 * never touches the match.
 */

import { ChessGame, type ChessGameMove } from "./engine/chess-game";
import { StockfishEngine } from "./engine/stockfish-engine";
import { LEVELS, type ChessLevel } from "./levels";
import { movePieces, type ChessPiece } from "./pieces";
import type {
  ChessColor,
  ChessMode,
  ChessMoveIntent,
  ChessPromotionPiece,
  ChessSnapshot,
} from "./types";

/** The time a piece takes to slide. Nothing is played meanwhile. */
const MOVE_MS = 360;
/** The last move stays in sight before the end card. */
const END_MS = 900;
const BOT_DELAY_MS = 350;
/** Never quicker: the player must see the move of the computer. */
const BOT_MIN_MS = 700;
/** Without an answer of the room, the player may try again. */
const INTENT_MS = 6_000;

export interface ChessView {
  snapshot: ChessSnapshot;
  pieces: readonly ChessPiece[];
  /**
   * A new position has a new `epoch`; inside one, `plies` counts the moves.
   * One more ply is a move to show, anything else a board to lay again.
   */
  epoch: number;
  plies: number;
  /** Whose side is at the bottom. */
  side: ChessColor;
  selected: string | null;
  targets: readonly { square: string; takes: boolean }[];
  /** A piece of the player that cannot move, just touched. */
  refused: string | null;
  promoting: boolean;
  /** The person in front of the screen may touch the board now. */
  canTouch: boolean;
  /** The game is over and its last move has been seen. */
  ended: boolean;
  /** Stockfish did not answer: the computer plays at random. */
  engineDown: boolean;
}

export class ChessMatch {
  private readonly game = new ChessGame();
  private readonly listeners = new Set<() => void>();
  private current: ChessView;

  private pieces: ChessPiece[] = [];
  private epoch = 0;
  private plies = 0;
  private side: ChessColor = "w";
  private selected: string | null = null;
  private targets: { square: string; takes: boolean }[] = [];
  private refused: string | null = null;
  private promotion: { from: string; to: string } | null = null;
  private thinking = false;
  private ended = false;
  private engineDown = false;

  private mode: ChessMode | null = null;
  private level: ChessLevel = "club";
  private bot: ChessColor | null = null;
  private humans = new Set<ChessColor>();
  private online = false;
  private locked = false;
  private busy = false;
  /** Goes up with each new position: what was planned before it is dropped. */
  private token = 0;
  private timers = new Set<number>();
  private intentTimer = 0;
  /** One remote move after the other, never two at once. */
  private remoteQueue: Promise<void> = Promise.resolve();
  private engine: StockfishEngine | null = null;

  private send: ((move: ChessMoveIntent) => void) | null = null;

  constructor() {
    this.lay();
    this.current = this.build();
  }

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  };

  view = () => this.current;

  // --- Start and stop --------------------------------------------------------

  startGame(mode: ChessMode, level: ChessLevel = "club"): void {
    this.online = false;
    this.locked = false;
    this.mode = mode;
    this.level = level;
    this.bot = mode === "vs-bot-white" ? "b" : mode === "vs-bot-black" ? "w" : null;
    this.humans = new Set((["w", "b"] as const).filter((side) => side !== this.bot));
    this.resetGame();
  }

  resetGame(): void {
    this.drop();
    this.side = this.bot === "w" ? "b" : "w";
    this.game.reset();
    this.lay();
    this.publish();
    this.scheduleBot();
  }

  /**
   * Online the room owns the position. A null colour is a spectator, who only
   * looks. `history` brings back the captures and the last move.
   */
  startOnline(color: ChessColor | null, fen: string, history: readonly string[]): void {
    this.online = true;
    this.mode = null;
    this.bot = null;
    this.setOnlineColor(color);
    this.side = color ?? "w";
    this.applyPosition(fen, history);
  }

  /** How a move goes to the room, which alone decides. */
  setSender(send: (move: ChessMoveIntent) => void): void {
    this.send = send;
  }

  setOnlineColor(color: ChessColor | null): void {
    this.humans = new Set(color ? [color] : []);
    this.publish();
  }

  /** Before the start, after the end, or while the connection is lost. */
  setLocked(locked: boolean): void {
    if (this.locked === locked) return;
    this.locked = locked;
    if (locked) this.release();
    this.publish();
  }

  /** Leaves the page: no timer and no computer stay behind. */
  stop(): void {
    this.drop();
    this.engine?.dispose();
    this.engine = null;
  }

  // --- The room --------------------------------------------------------------

  /** Adopts the position of the room, replaying its moves when they lead there. */
  applyPosition(fen: string, history: readonly string[]): void {
    this.drop();
    this.game.reset();
    const replayed =
      history.every((san) => {
        const move = this.game.allLegalMoves().find((legal) => legal.san === san);
        return move && this.game.move(move as ChessGameMove);
      }) && this.game.fen() === fen;
    if (!replayed) this.game.load(fen);
    this.lay();
    this.publish();
  }

  applyRemoteMove(move: ChessGameMove): void {
    if (!this.online) return;
    const { token } = this;
    this.remoteQueue = this.remoteQueue.then(() => {
      // The position was adopted meanwhile: this move is already in it.
      if (token === this.token) return this.play(move);
    });
  }

  /** The room refused the move: the player may try another. */
  clearPendingIntent(): void {
    window.clearTimeout(this.intentTimer);
    this.busy = false;
    this.release();
    this.publish();
  }

  getFen(): string {
    return this.game.fen();
  }

  // --- The player ------------------------------------------------------------

  touch(square: string): void {
    if (!this.canTouch()) return;
    const from = this.selected;
    const target = this.targets.some((target) => target.square === square);
    this.release();

    if (from && target) {
      if (this.game.needsPromotion(from, square)) {
        this.promotion = { from, to: square };
        this.publish();
      } else {
        this.commit({ from, to: square });
      }
      return;
    }

    if (square !== from && this.game.pieceAt(square)?.color === this.game.turn()) {
      const moves = this.game.legalMovesFrom(square);
      if (moves.length === 0) {
        this.refused = square;
      } else {
        this.selected = square;
        // A promotion is four moves to the same square.
        this.targets = [
          ...new Map(
            moves.map(({ to, captured }) => [
              to,
              { square: to, takes: captured !== undefined },
            ]),
          ).values(),
        ];
      }
    }
    this.publish();
  }

  resolvePromotion(promotion: ChessPromotionPiece): void {
    if (!this.promotion) return;
    const move = { ...this.promotion, promotion };
    this.promotion = null;
    this.commit(move);
  }

  cancelPromotion(): void {
    this.promotion = null;
    this.publish();
  }

  flipView(): void {
    this.side = this.side === "w" ? "b" : "w";
    this.publish();
  }

  // --- Inside ----------------------------------------------------------------

  private canTouch(): boolean {
    return (
      (this.mode !== null || this.online) &&
      !this.locked &&
      !this.busy &&
      !this.promotion &&
      !this.game.isGameOver() &&
      this.humans.has(this.game.turn())
    );
  }

  private commit(move: ChessGameMove): void {
    if (!this.online) {
      void this.play(move);
      return;
    }
    // Never played here first: the room may still refuse it.
    this.busy = true;
    this.publish();
    this.send?.(move);
    window.clearTimeout(this.intentTimer);
    this.intentTimer = window.setTimeout(() => this.clearPendingIntent(), INTENT_MS);
  }

  private async play(move: ChessGameMove): Promise<void> {
    window.clearTimeout(this.intentTimer);
    const { token } = this;
    this.release();
    this.promotion = null;
    if (!this.game.move(move)) {
      // A missed message: the view adopts the position of the room soon.
      this.busy = false;
      this.publish();
      return;
    }

    this.pieces = movePieces(this.pieces, this.game.lastMove()!);
    this.plies += 1;
    this.busy = true;
    this.publish();

    await this.wait(MOVE_MS);
    if (token !== this.token) return;
    this.busy = false;
    this.publish();
    if (this.game.isGameOver()) this.end(END_MS - MOVE_MS);
    else this.scheduleBot();
  }

  private end(delay: number): void {
    const { token } = this;
    void this.wait(delay).then(() => {
      if (token !== this.token) return;
      this.ended = true;
      this.publish();
    });
  }

  private scheduleBot(): void {
    if (!this.bot || this.game.turn() !== this.bot) return;
    const { token } = this;
    this.busy = true;
    this.thinking = true;
    this.publish();
    void Promise.all([
      this.wait(BOT_DELAY_MS).then(() => (token === this.token ? this.botMove() : null)),
      this.wait(BOT_MIN_MS),
    ]).then(([move]) => {
      if (token !== this.token) return;
      this.thinking = false;
      this.busy = false;
      if (move) void this.play(move);
    });
  }

  private async botMove(): Promise<ChessGameMove | null> {
    const { engine, random } = LEVELS[this.level];
    // A random answer to a check would look broken.
    if (!this.game.isCheck() && Math.random() < random) return this.game.randomMove();
    try {
      this.engine ??= new StockfishEngine();
      const uci = await this.engine.bestMove(this.game.fen(), engine);
      this.engineDown = false;
      return (uci ? this.game.moveFromUci(uci) : null) ?? this.game.randomMove();
    } catch (error) {
      console.warn("[chess] stockfish unavailable", error);
      this.engineDown = true;
      return this.game.randomMove();
    }
  }

  /** Another position comes: forget all that was under way. */
  private drop(): void {
    this.token += 1;
    this.timers.forEach((timer) => window.clearTimeout(timer));
    this.timers.clear();
    window.clearTimeout(this.intentTimer);
    this.remoteQueue = Promise.resolve();
    this.release();
    this.promotion = null;
    this.busy = false;
    this.thinking = false;
    this.ended = false;
  }

  private release(): void {
    this.selected = null;
    this.targets = [];
    this.refused = null;
  }

  private lay(): void {
    this.epoch += 1;
    this.plies = 0;
    this.pieces = this.game
      .boardPieces()
      .map((piece) => ({ ...piece, id: `${this.epoch}-${piece.square}` }));
    if (this.game.isGameOver()) this.ended = true;
  }

  private wait(ms: number): Promise<void> {
    return new Promise((resolve) => {
      const timer = window.setTimeout(() => {
        this.timers.delete(timer);
        resolve();
      }, ms);
      this.timers.add(timer);
    });
  }

  private build(): ChessView {
    return {
      snapshot: this.game.snapshot(this.thinking),
      pieces: this.pieces,
      epoch: this.epoch,
      plies: this.plies,
      side: this.side,
      selected: this.selected,
      targets: this.targets,
      refused: this.refused,
      promoting: this.promotion !== null,
      canTouch: this.canTouch(),
      ended: this.ended,
      engineDown: this.engineDown,
    };
  }

  private publish(): void {
    this.current = this.build();
    this.listeners.forEach((listener) => listener());
  }
}
