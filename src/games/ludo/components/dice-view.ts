/**
 * What is seen of the die: in its card, shaken in the hand, thrown, stopped on the board, then
 * back in its card. It only shows: the throw comes from `dice-physics.ts`, pose by pose, and is
 * never changed once the die is free.
 *
 * It looks as in `/ludo/de-*.webp`: same light, same colours, same pips. In its card it is seen
 * from the side of these pictures; over the board, from the side of the board's picture.
 */
import { INSIDE, POSES, type Knock, type ThrowResult } from "./dice-physics";

type Vector = readonly [x: number, y: number, z: number];
type Turn = readonly [w: number, x: number, y: number, z: number];
/** From where it is seen: three directions of the screen, on the table. */
interface Eye {
  right: Vector;
  up: Vector;
  to: Vector;
}

const mix = (from: number, to: number, k: number) => from + (to - from) * k;
const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value));
const smooth = (k: number) => k * k * (3 - 2 * k);
const dot = (a: Vector, b: Vector) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** `side` and `above` in degrees. */
function eyeAt(side: number, above: number): Eye {
  const [s, a] = [(side * Math.PI) / 180, (above * Math.PI) / 180];
  return {
    right: [Math.cos(s), 0, -Math.sin(s)],
    up: [-Math.sin(a) * Math.sin(s), Math.cos(a), -Math.sin(a) * Math.cos(s)],
    to: [Math.cos(a) * Math.sin(s), Math.sin(a), Math.cos(a) * Math.cos(s)],
  };
}

/** Measured on `/ludo/de-*.webp`, 240 wide: half an edge, and the middle of the die. */
const HALF = 70.32 / 240;
const MIDDLE = { x: 119.55 / 240 - 0.5, y: 115.19 / 240 - 0.5 };
const CARD_EYE = { side: 24.05, above: 52.03 };
/** The pictures of the board: a cell is 0.8988 high. */
const BOARD_EYE = { side: 0, above: 64 };

/** In half edges. */
const ROUND = 0.29;
const FLAT = 1 - ROUND;
/** The middle of a round corner. */
const TIP = FLAT + ROUND / Math.sqrt(3);
const PIP = { at: 0.4986, size: 0.172 };

/** As `NUMBERS` in `dice-physics.ts`. */
const FACES: readonly { number: number; normal: Vector; a: Vector; b: Vector }[] = [
  { number: 1, normal: [0, 1, 0], a: [1, 0, 0], b: [0, 0, -1] },
  { number: 6, normal: [0, -1, 0], a: [1, 0, 0], b: [0, 0, 1] },
  { number: 2, normal: [0, 0, 1], a: [1, 0, 0], b: [0, 1, 0] },
  { number: 5, normal: [0, 0, -1], a: [-1, 0, 0], b: [0, 1, 0] },
  { number: 3, normal: [1, 0, 0], a: [0, 0, -1], b: [0, 1, 0] },
  { number: 4, normal: [-1, 0, 0], a: [0, 0, 1], b: [0, 1, 0] },
];

/** Under each number on top, what its picture shows in front and on the right. */
const SEEN: Record<number, readonly [front: number, right: number]> = {
  1: [2, 3],
  2: [3, 1],
  3: [1, 2],
  4: [1, 2],
  5: [3, 1],
  6: [2, 3],
};

const PIPS: Record<number, readonly (readonly [number, number])[]> = {
  1: [[0, 0]],
  2: [[1, 1], [-1, -1]],
  3: [[1, 1], [0, 0], [-1, -1]],
  4: [[1, 1], [1, -1], [-1, 1], [-1, -1]],
  5: [[1, 1], [1, -1], [0, 0], [-1, 1], [-1, -1]],
  6: [[1, 1], [1, 0], [1, -1], [-1, 1], [-1, 0], [-1, -1]],
};

/* --- Turning --------------------------------------------------------------------------- */

/** The three columns of a rotation: where x, y and z go. */
function columnsOf([w, x, y, z]: Turn): readonly [Vector, Vector, Vector] {
  return [
    [1 - 2 * (y * y + z * z), 2 * (x * y + w * z), 2 * (x * z - w * y)],
    [2 * (x * y - w * z), 1 - 2 * (x * x + z * z), 2 * (y * z + w * x)],
    [2 * (x * z + w * y), 2 * (y * z - w * x), 1 - 2 * (x * x + y * y)],
  ];
}

const applied = ([x, y, z]: readonly [Vector, Vector, Vector], [a, b, c]: Vector): Vector => [
  x[0] * a + y[0] * b + z[0] * c,
  x[1] * a + y[1] * b + z[1] * c,
  x[2] * a + y[2] * b + z[2] * c,
];

function between(from: Turn, to: Turn, k: number): Turn {
  const cosine = from[0] * to[0] + from[1] * to[1] + from[2] * to[2] + from[3] * to[3];
  const way = cosine < 0 ? -1 : 1;
  const angle = Math.acos(Math.min(1, Math.abs(cosine)));
  const [p, q] =
    angle < 0.001
      ? [1 - k, k]
      : [Math.sin((1 - k) * angle) / Math.sin(angle), Math.sin(k * angle) / Math.sin(angle)];
  return [0, 1, 2, 3].map((i) => p * from[i] + way * q * to[i]) as unknown as Turn;
}

/** How the die is turned in the picture of this number. */
export function turnShowing(from: number): Turn {
  const find = (number: number): Vector => FACES.find((face) => face.number === number)!.normal;
  const y = find(from);
  const [front, right] = SEEN[from].map(find);
  const [cx, cy, cz] = [
    y[1] * front[2] - y[2] * front[1],
    y[2] * front[0] - y[0] * front[2],
    y[0] * front[1] - y[1] * front[0],
  ];
  // The pictures of 4, 5 and 6 are in the mirror of 1, 2 and 3: then its sides are exchanged.
  const [x, z] = dot([cx, cy, cz], right) > 0 ? [right, front] : [front, right];
  // The rows are x, y, z. At least one of these four is not small.
  const all: Turn[] = [
    [1 + x[0] + y[1] + z[2], z[1] - y[2], x[2] - z[0], y[0] - x[1]],
    [z[1] - y[2], 1 + x[0] - y[1] - z[2], x[1] + y[0], x[2] + z[0]],
    [x[2] - z[0], x[1] + y[0], 1 - x[0] + y[1] - z[2], y[2] + z[1]],
    [y[0] - x[1], x[2] + z[0], y[2] + z[1], 1 - x[0] - y[1] + z[2]],
  ];
  const best = all.reduce((a, b) => (Math.hypot(...b) > Math.hypot(...a) ? b : a));
  const size = Math.hypot(...best);
  return best.map((value) => value / size) as unknown as Turn;
}

/* --- The drawing ------------------------------------------------------------------------- */

/** As in the pictures: the top is the lightest, then the front, then the right. */
const lightOf = ([x, y, z]: Vector) => 0.8 + 0.2 * clamp(0.3 * x + y + 0.85 * z, -0.5, 1);
const body = (light: number) =>
  `rgb(${Math.round(247 * light)} ${Math.round(236 * light)} ${Math.round(220 * (light + (1 - light) * 0.35))})`;
const ink = (light: number) => {
  const k = clamp((1 - light) / 0.15, 0, 1);
  return `rgb(${Math.round(mix(57, 84, k))} ${Math.round(mix(42, 76, k))} ${Math.round(mix(110, 102, k))})`;
};

type Point = readonly [x: number, y: number];

/** The outline of some points, clockwise on the screen. */
function hullOf(points: Point[]): Point[] {
  const sorted = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const half = (list: Point[]) => {
    const line: Point[] = [];
    for (const p of list) {
      while (line.length > 1) {
        const [a, b] = line.slice(-2);
        if ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) > 1e-6) break;
        line.pop();
      }
      line.push(p);
    }
    return line.slice(0, -1);
  };
  return [...half(sorted), ...half(sorted.reverse())];
}

/** The outline, pushed out by the round of the corners. */
function outline(pen: CanvasRenderingContext2D, points: Point[], round: number, x = 0) {
  const hull = hullOf(points);
  const angles = hull.map(([ax, ay], index) => {
    const [bx, by] = hull[(index + 1) % hull.length];
    return Math.atan2(by - ay, bx - ax) - Math.PI / 2;
  });
  pen.beginPath();
  hull.forEach(([px, py], index) =>
    pen.arc(px + x, py, round, angles.at(index - 1)!, angles[index]),
  );
  pen.closePath();
}

const CORNERS: Vector[] = [-FLAT, FLAT].flatMap((x) =>
  [-FLAT, FLAT].flatMap((y) => [-FLAT, FLAT].map((z): Vector => [x, y, z])),
);
const AXES: Vector[] = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];

const sum = (...list: (readonly [Vector, number])[]): Vector =>
  [0, 1, 2].map((i) => list.reduce((total, [v, k]) => total + v[i] * k, 0)) as unknown as Vector;

/** The die, its middle at `x`, `y`. `unit`: half an edge, in pixels. */
export function drawDie(
  pen: CanvasRenderingContext2D,
  x: number,
  y: number,
  unit: number,
  turn: Turn,
  eye: Eye,
) {
  const columns = columnsOf(turn);
  const see = (v: Vector): Point => [dot(v, eye.right) * unit, -dot(v, eye.up) * unit];
  const faces = AXES.map((axis) => {
    const normal = applied(columns, axis);
    return { normal, facing: dot(normal, eye.to) };
  }).sort((a, b) => b.facing - a.facing);
  const seen = faces.filter(({ facing }) => facing > 0);

  pen.save();
  pen.translate(x, y);
  outline(pen, CORNERS.map((corner) => see(applied(columns, corner))), ROUND * unit);
  pen.clip();
  pen.fillStyle = body(lightOf(seen[0].normal));
  pen.fillRect(-2 * unit, -2 * unit, 4 * unit, 4 * unit);

  const shape = (points: Vector[]) => {
    pen.beginPath();
    for (const point of points) pen.lineTo(...see(point));
    pen.closePath();
    pen.fill();
  };
  // The flat part of the faces, up to their edges.
  for (const { normal } of seen) {
    const [u, v] = faces.filter((face) => Math.abs(dot(face.normal, normal)) < 0.5 && face.facing >= 0);
    pen.fillStyle = body(lightOf(normal));
    shape([[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([a, b]) => sum([normal, 1], [u.normal, a], [v.normal, b])));
  }
  // The round edges: the light goes from one face to the next.
  // Those of the outline first: the others go over their ends.
  for (const { normal: m, facing: other } of [...faces].reverse()) {
    for (const { normal: n, facing } of seen) {
      if (Math.abs(dot(n, m)) > 0.5 || (other > 0 && other >= facing)) continue;
      const along: Vector = [n[1] * m[2] - n[2] * m[1], n[2] * m[0] - n[0] * m[2], n[0] * m[1] - n[1] * m[0]];
      // Behind, only what can be seen of the round.
      const last = other > 0 ? Math.PI / 2 : Math.atan2(facing, -other);
      const at = (angle: number) => sum([n, Math.cos(angle)], [m, Math.sin(angle)]);
      const from = see(sum([n, 1], [m, FLAT]));
      const end = see(sum([n, FLAT], [m, FLAT], [at(last), ROUND]));
      const [ax, ay] = see(along);
      // Across the edge on the screen, not along it.
      const wide = Math.hypot(ax, ay) || 1;
      const across = ((end[0] - from[0]) * -ay + (end[1] - from[1]) * ax) / wide;
      const light = pen.createLinearGradient(
        from[0],
        from[1],
        from[0] + (-ay / wide) * across,
        from[1] + (ax / wide) * across,
      );
      for (const k of [0, 0.5, 1]) light.addColorStop(k, body(Math.min(1, lightOf(at(last * k)) + (k === 0.5 ? 0.015 : 0))));
      pen.fillStyle = light;
      // At both ends the edge goes to a point, in the middle of the round corner.
      const tip = (way: number) => sum([n, TIP], [m, TIP], [along, way * TIP]);
      shape(
        other > 0
          ? [
              sum([n, 1], [m, FLAT], [along, FLAT]),
              sum([n, 1], [m, FLAT], [along, -FLAT]),
              tip(-1),
              sum([n, FLAT], [m, 1], [along, -FLAT]),
              sum([n, FLAT], [m, 1], [along, FLAT]),
              tip(1),
            ]
          : [
              sum([n, 1], [m, FLAT], [along, FLAT]),
              sum([n, 1], [m, FLAT], [along, -FLAT]),
              sum([n, 1], [m, 1], [along, -1]),
              sum([n, 1], [m, 1], [along, 1]),
            ],
      );
    }
  }

  for (const face of FACES) {
    const normal = applied(columns, face.normal);
    if (dot(normal, eye.to) < 0.02) continue;
    const [a, b] = [applied(columns, face.a), applied(columns, face.b)];
    const [[ax, ay], [bx, by]] = [see(a), see(b)];
    pen.fillStyle = ink(lightOf(normal));
    for (const [i, j] of PIPS[face.number]) {
      const [cx, cy] = see(sum([normal, 1], [a, i * PIP.at], [b, j * PIP.at]));
      pen.save();
      pen.transform(ax, ay, bx, by, cx, cy);
      pen.beginPath();
      pen.arc(0, 0, PIP.size, 0, 7);
      pen.fill();
      pen.restore();
    }
  }
  pen.restore();
}

/** On the table, towards the right: wide and light when the die is high. */
export function drawShadow(
  pen: CanvasRenderingContext2D,
  x: number,
  y: number,
  unit: number,
  high: number,
  turn: Turn,
  eye: Eye,
  density: number,
) {
  const columns = columnsOf(turn);
  const points = CORNERS.map((corner): Point => {
    const [cx, cy, cz] = applied(columns, corner);
    const over = cy + 1 + high;
    const ground: Vector = [cx, -1 - high, cz];
    return [
      x + (dot(ground, eye.right) + over * 0.22) * unit,
      y + (-dot(ground, eye.up) + over * 0.02) * unit,
    ];
  });
  // Only the shadow is drawn: the shape itself is far outside.
  const far = 4_000;
  pen.save();
  pen.shadowColor = `rgb(0 0 0 / ${(0.38 / (1 + high * 0.3)).toFixed(3)})`;
  pen.shadowBlur = (0.3 + high * 0.16) * unit * density;
  pen.shadowOffsetX = far * density;
  pen.fillStyle = "#000";
  outline(pen, points, ROUND * unit, -far);
  pen.fill();
  pen.restore();
}

/* --- From the card to the board and back --------------------------------------------------- */

/** Where the board is on the screen, as in `wooden-board.tsx`. */
export interface BoardPlace {
  /** Its middle, and the width of a cell, in pixels. */
  x: number;
  y: number;
  u: number;
  /** From its middle to its wood, in cells: `INSIDE` of `wooden-board.tsx`. */
  edge: number;
  /** How much it is turned for the reader, in radians. */
  angle: number;
}

/** From the hand to the free flight: the die leaves the card. */
const LEAVE_MS = 190;
export const BACK_MS = 520;
const MELT_MS = 60;

interface Look {
  x: number;
  y: number;
  /** Half an edge, in pixels. */
  unit: number;
  /** Over the table, in half edges. */
  high: number;
  turn: Turn;
  /** 0: as in its card. 1: as on the board. */
  eye: number;
}

const times = (a: Turn, b: Turn): Turn => [
  a[0] * b[0] - a[1] * b[1] - a[2] * b[2] - a[3] * b[3],
  a[0] * b[1] + a[1] * b[0] + a[2] * b[3] - a[3] * b[2],
  a[0] * b[2] - a[1] * b[3] + a[2] * b[0] + a[3] * b[1],
  a[0] * b[3] + a[1] * b[2] - a[2] * b[1] + a[3] * b[0],
];
const around = (axis: Vector, angle: number): Turn => {
  const s = Math.sin(angle / 2);
  return [Math.cos(angle / 2), axis[0] * s, axis[1] * s, axis[2] * s];
};

/** The die of one table. `slot`: the square element of its card, with the six pictures. */
export class DiceView {
  private readonly canvas = document.createElement("canvas");
  private readonly pen = this.canvas.getContext("2d");
  private frame = 0;
  private density = 1;
  private dirty: [number, number, number, number] | null = null;
  private look: Look | null = null;
  private draw: ((now: number) => boolean) | null = null;

  constructor(
    private readonly slot: () => HTMLElement | null,
    private readonly board: () => BoardPlace | null,
    private readonly knocked: (knock: Knock) => void = () => {},
  ) {
    this.canvas.setAttribute("aria-hidden", "true");
    this.canvas.style.cssText =
      "position:fixed;inset:0;z-index:20;width:100%;height:100%;max-width:none;pointer-events:none";
  }

  /* What others ask ------------------------------------------------------------------------ */

  /** Shaken in its card, as long as nothing else is asked. `power`: read at each picture. */
  shake(face: number, power: () => number) {
    const start = performance.now();
    let last = start;
    let phase = 0;
    let turn = turnShowing(face);
    this.play((now) => {
      const home = this.home();
      if (!home) return false;
      const force = power();
      const lifted = smooth(clamp((now - start) / 140, 0, 1));
      const delta = Math.min(0.05, (now - last) / 1_000);
      last = now;
      phase += delta * mix(34, 62, force);
      const reach = home.unit * mix(0.12, 0.62, force) * lifted;
      // It hits the sides of the hand: each turn is a little different.
      const spin = mix(1.5, 17, force) * delta * lifted;
      turn = times(around([0.62, 0.35, 0.7], spin * (1 + 0.5 * Math.sin(phase * 0.37))), turn);
      turn = times(around([-0.5, 0.8, 0.33], spin * Math.sin(phase * 0.61)), turn);
      this.show({
        x: home.x + Math.sin(phase) * reach,
        y: home.y - lifted * home.unit * 0.5 + Math.cos(phase * 1.31) * reach * 0.6,
        unit: home.unit * mix(1, 1.18, lifted),
        high: lifted * 0.8,
        turn,
        eye: 0,
      });
      return true;
    });
  }

  /** Free: what the physics gives, pose by pose. */
  throw(result: ThrowResult): Promise<void> {
    const from = this.look ?? this.home();
    const { poses, knocks } = result;
    const count = poses.length / 7;
    const start = performance.now();
    let next = 0;
    return new Promise((done) => {
      this.play((now) => {
        const ms = now - start;
        const at = Math.min(count - 1, (ms / 1_000) * POSES);
        while (next < knocks.length && knocks[next].at * 1_000 <= ms) this.knocked(knocks[next++]);
        const free = this.onBoard(poses, at);
        if (!free || !from) return done(), false;
        // Still in the air: it goes from the card of this screen to the place of the throw.
        const k = smooth(clamp(ms / LEAVE_MS, 0, 1));
        this.show(
          k < 1
            ? {
                x: mix(from.x, free.x, k),
                y: mix(from.y, free.y, k),
                unit: mix(from.unit, free.unit, k),
                high: mix(from.high, free.high, k),
                turn: between(from.turn, free.turn, k),
                eye: k,
              }
            : free,
        );
        if (at < count - 1) return true;
        // It stays there. Another size of the screen: the same place on the board.
        this.again = () => {
          const look = this.onBoard(poses, count - 1);
          if (look) this.show(look);
        };
        done();
        return false;
      });
    });
  }

  /** Back in its card, on the picture of `face`: two small jumps. */
  back(face: number): Promise<void> {
    const from = this.look;
    const end = turnShowing(face);
    const start = performance.now();
    let landed = false;
    return new Promise((done) => {
      this.play((now) => {
        const home = this.home();
        const t = clamp((now - start) / BACK_MS, 0, 1);
        if (!home || !from || t >= 1) return this.stop(), done(), false;
        const first = 0.74;
        const k = Math.min(1, t / first);
        const eased = smooth(k);
        const far = Math.hypot(home.x - from.x, home.y - from.y);
        const arc =
          k < 1
            ? 4 * k * (1 - k) * (18 + 0.16 * far)
            : 4 * ((t - first) / (1 - first)) * (1 - (t - first) / (1 - first)) * home.unit * 0.7;
        if (k === 1 && !landed) {
          landed = true;
          this.knocked({ at: 0, force: 0.35, border: false });
        }
        const unit = mix(from.unit, home.unit, eased);
        this.show({
          x: mix(from.x, home.x, eased),
          y: mix(from.y, home.y, eased) - arc,
          unit,
          high: mix(from.high, 0, eased) + arc / unit / 0.5,
          turn: between(from.turn, end, smooth(Math.min(1, k * 1.05))),
          eye: 1 - eased,
        }, { face, k: clamp((now - start - BACK_MS + MELT_MS) / MELT_MS, 0, 1) });
        return true;
      });
    });
  }

  /** The die is only the picture of its card. */
  stop() {
    cancelAnimationFrame(this.frame);
    this.frame = 0;
    this.draw = this.look = this.again = null;
    this.canvas.remove();
    if (this.hidden) this.hidden.style.opacity = "";
    this.hidden = null;
    window.removeEventListener("resize", this.resized);
  }

  /** The middle of the die on the screen. */
  get place() {
    return this.look && { x: this.look.x, y: this.look.y, unit: this.look.unit };
  }

  /* Inside --------------------------------------------------------------------------------- */

  private again: (() => void) | null = null;
  /** The board or the card has another place on the screen. */
  resized = () => {
    this.measure();
    if (this.canvas.isConnected) this.hide();
    this.again?.();
  };

  private play(draw: (now: number) => boolean) {
    this.draw = draw;
    this.again = null;
    if (!this.canvas.isConnected) {
      (document.fullscreenElement ?? document.body).append(this.canvas);
      this.measure();
      window.addEventListener("resize", this.resized);
    }
    cancelAnimationFrame(this.frame);
    this.paint();
    if (this.canvas.isConnected) this.hide();
  }

  private hidden: HTMLElement | null = null;
  /** The picture of the card, which is another one on a turned screen. */
  private hide() {
    const slot = this.slot();
    if (slot === this.hidden) return;
    if (this.hidden) this.hidden.style.opacity = "";
    if (slot) slot.style.opacity = "0";
    this.hidden = slot;
  }

  private paint = () => {
    const draw = this.draw;
    if (!draw) return;
    const more = draw(performance.now());
    // What it asked for may have begun another movement.
    if (this.draw !== draw) return;
    if (more) this.frame = requestAnimationFrame(this.paint);
    else this.draw = null;
  };

  private measure() {
    this.density = Math.min(2, window.devicePixelRatio || 1);
    this.canvas.width = Math.round(window.innerWidth * this.density);
    this.canvas.height = Math.round(window.innerHeight * this.density);
    this.dirty = null;
  }

  private home(): Look | null {
    const slot = this.slot();
    if (!slot) return null;
    const { left, top, width } = slot.getBoundingClientRect();
    return {
      x: left + width * (0.5 + MIDDLE.x),
      y: top + width * (0.5 + MIDDLE.y),
      unit: HALF * width,
      high: 0,
      turn: turnShowing(1),
      eye: 0,
    };
  }

  private onBoard(poses: Float32Array, at: number): Look | null {
    const board = this.board();
    if (!board) return null;
    const index = Math.floor(at);
    const a = index * 7;
    const b = Math.min(poses.length - 7, a + 7);
    const k = at - index;
    const read = (i: number) => mix(poses[a + i], poses[b + i], k);
    const turnAt = (i: number): Turn => [poses[i + 3], poses[i + 4], poses[i + 5], poses[i + 6]];
    const [cos, sin] = [Math.cos(board.angle), Math.sin(board.angle)];
    const [px, py, pz] = [read(0), read(1), read(2)];
    const eye = eyeAt(BOARD_EYE.side, BOARD_EYE.above);
    const half = (board.u * board.edge) / INSIDE;
    const ground: Vector = [px * cos - pz * sin, 0, px * sin + pz * cos];
    const high = Math.max(0, py - 1);
    return {
      x: board.x + dot(ground, eye.right) * half,
      y: board.y - dot(ground, eye.up) * half - py * eye.up[1] * half,
      unit: half * (1 + high * 0.035),
      high,
      turn: times(around([0, 1, 0], -board.angle), between(turnAt(a), turnAt(b), k)),
      eye: 1,
    };
  }

  /** `melt`: the picture of the card comes over the drawing, at the very end. */
  private show(look: Look, melt?: { face: number; k: number }) {
    this.look = look;
    const { pen, density } = this;
    if (!pen) return;
    pen.setTransform(density, 0, 0, density, 0, 0);
    if (this.dirty) pen.clearRect(...this.dirty);
    const { x, y, unit, high, turn } = look;
    const eye = eyeAt(mix(CARD_EYE.side, BOARD_EYE.side, look.eye), mix(CARD_EYE.above, BOARD_EYE.above, look.eye));
    drawShadow(pen, x, y, unit, high, turn, eye, density);
    drawDie(pen, x, y, unit, turn, eye);
    const reach = unit * (2.6 + high * 0.9);
    this.dirty = [x - reach, y - reach, reach * 2, reach * 2];
    const image = melt && melt.k > 0 && this.slot()?.querySelectorAll("img")[melt.face - 1];
    if (image && image.complete && image.naturalWidth) {
      const width = unit / HALF;
      pen.globalAlpha = melt.k;
      pen.drawImage(image, x - width * (0.5 + MIDDLE.x), y - width * (0.5 + MIDDLE.y), width, width);
      pen.globalAlpha = 1;
    }
  }
}
