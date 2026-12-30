import type { Ball, MatchState, Side } from "./engine/types";
import { startFall, stepFall, type Fall, type Spot } from "./fall";

/** The last ball is watched this long before the end window. */
const END_DELAY = 1.6;
const RING_SECONDS = 0.36;
const TRAIL_LENGTH = 24;

/**
 * What is drawn around the ball: its trail, the ring of a bounce, its fall
 * after the point. In the coordinates of the engine, stepped with it, and never
 * read by the rules.
 */
export class Effects {
  fall: Fall | null = null;
  ring: (Spot & { time: number }) | null = null;
  trail: Spot[] = [];
  /** The ball comes from a powered hit of the reader. */
  red = false;

  private sight = { floor: 5.8, aside: 3 };
  /** Nobody saw this point: the end window does not wait for it. */
  private unseen = false;
  private onSpent = () => {};

  /** How far the floor is seen on this screen. */
  look(floor: number, aside: number) {
    this.sight = { floor, aside };
  }

  /** Called when a prepared power shot has been played, or lost. */
  whenSpent(listener: () => void) {
    this.onSpent = listener;
    return () => {
      this.onSpent = () => {};
    };
  }

  serve() {
    this.fall = null;
    this.trail = [];
    this.red = false;
  }

  hit(own: boolean, powered: boolean) {
    this.red = own && powered;
    this.trail = [];
    if (own) this.onSpent();
  }

  bounce({ x, y, z }: Spot) {
    this.ring = { x, y, z, time: 0 };
  }

  /** `ball` with its real speed. */
  point(ball: Ball, winner: Side, reason: string, near: 1 | -1 = 1) {
    this.fall = startFall({ ball, winner, reason, near, ...this.sight });
    this.unseen = false;
    this.onSpent();
  }

  step(dt: number, state: MatchState, ball: Spot) {
    if (state === "paused") return;
    if (state === "ready" || state === "intro") this.fall = null;
    // Back after a reload, in the middle of a point: it falls straight.
    if (!this.fall && (state === "point" || state === "over")) {
      const { x, y, z } = ball;
      this.point({ x, y, z, vx: 0, vy: 0, vz: 0 }, 0, "");
      this.unseen = true;
    }
    if (this.fall) {
      stepFall(this.fall, dt);
      if (this.fall.bounce) this.bounce(this.fall.bounce);
      this.fall.bounce = null;
    } else if (state === "playing") {
      this.trail.push({ x: ball.x, y: ball.y, z: ball.z });
      if (this.trail.length > TRAIL_LENGTH) this.trail.shift();
    }
    if (this.ring && (this.ring.time += dt) > RING_SECONDS) this.ring = null;
  }

  /** The end window may open. */
  settled() {
    return !this.fall || this.unseen || this.fall.time > END_DELAY;
  }
}
