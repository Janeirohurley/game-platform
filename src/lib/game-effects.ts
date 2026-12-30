import { readText } from "@/lib/games/stored-text";

/**
 * Dust, sparks, trails, confetti and small gestures, for every game. Nothing
 * here touches a game: without this file a match is the same.
 *
 * Everything is drawn in a canvas that only works when there is something to
 * show, and only clears what was touched. An effect finds its place from its
 * age: same movement on a slow or a fast device. Places are in pixels of the
 * window. When the device asks for less motion, nothing is drawn or moved.
 */

export const GOLD = "#ffd54a";
export const CREAM = "#fff0cf";
export const VIOLET = "#8f74ff";
const CONFETTI = [GOLD, CREAM, VIOLET, "#12a35a", "#ff8a5c"];

/** « Effets », kept on this device for all the games. */
export const EFFECTS_KEY = "arena:effects";

/** Left, top, right, bottom: all that an effect may touch. */
type Zone = readonly [number, number, number, number];
type Draw = (progress: number, seconds: number) => void;
type Target = Element | null | undefined;

const between = (from: number, to: number) => from + (to - from) * Math.random();
const around = (x: number, y: number, reach: number): Zone => [
  x - reach,
  y - reach,
  x + reach,
  y + reach,
];

/** The middle of an element, and its width. */
export function spotOn(element: Element) {
  const { left, top, width, height } = element.getBoundingClientRect();
  return { x: left + width / 2, y: top + height / 2, u: width };
}

export const effectsOn = () =>
  typeof window !== "undefined" &&
  readText(EFFECTS_KEY) !== "non" &&
  !window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** One canvas, one instance. */
export class Effects {
  private canvas: HTMLCanvasElement | null = null;
  private pen!: CanvasRenderingContext2D;
  private readonly glows = new Map<string, HTMLCanvasElement>();
  private list: { from: number; life: number; draw: Draw; zone: Zone | null }[] = [];
  private frame = 0;
  private density = 1;
  private box = { x: 0, y: 0, width: 0, height: 0 };
  /** What was drawn last, to clear. */
  private dirty: Zone | "all" | null = null;
  /** The window of the end and its picture: the rain falls behind them. */
  private hidden: Element[] = [];
  /** Where nothing is ever drawn. */
  private closed: () => Element[] = () => [];
  private onEmpty: (() => void) | null = null;

  /** `most`: how many at once; beyond, the oldest goes. */
  constructor(private readonly most = 420) {}

  start(canvas: HTMLCanvasElement): () => void {
    const pen = canvas.getContext("2d");
    if (!pen) return () => {};
    this.canvas = canvas;
    this.pen = pen;
    const observer = new ResizeObserver(this.measure);
    observer.observe(canvas);
    this.measure();
    return () => {
      observer.disconnect();
      if (this.canvas !== canvas) return;
      this.clear();
      cancelAnimationFrame(this.frame);
      this.frame = 0;
      this.canvas = null;
    };
  }

  /** Nothing is drawn over these elements, as long as the game is there. */
  protect(elements: () => Element[]): () => void {
    this.closed = elements;
    return () => {
      this.closed = () => [];
    };
  }

  clear() {
    this.list = [];
    this.hidden = [];
    if (this.canvas) this.wipe("all");
    this.dirty = null;
    this.empty();
  }

  private empty() {
    this.onEmpty?.();
    this.onEmpty = null;
  }

  private measure = () => {
    if (!this.canvas) return;
    const { left, top, width, height } = this.canvas.getBoundingClientRect();
    this.density = Math.min(1.5, window.devicePixelRatio || 1);
    this.box = { x: left, y: top, width, height };
    this.canvas.width = Math.round(width * this.density);
    this.canvas.height = Math.round(height * this.density);
    this.dirty = null;
  };

  /** `zone` null: the whole canvas. */
  private add(life: number, draw: Draw, delay: number, zone: Zone | null) {
    if (!this.canvas || !effectsOn()) return;
    if (this.list.length >= this.most) this.list.shift();
    this.list.push({ from: performance.now() + delay, life, draw, zone });
    if (!this.frame) this.frame = requestAnimationFrame(this.paint);
  }

  private wipe(zone: Zone | "all") {
    const { pen, density, box } = this;
    pen.setTransform(density, 0, 0, density, -box.x * density, -box.y * density);
    if (zone === "all") pen.clearRect(box.x, box.y, box.width, box.height);
    else pen.clearRect(zone[0], zone[1], zone[2] - zone[0], zone[3] - zone[1]);
  }

  private paint = () => {
    const { pen, box } = this;
    const now = performance.now();
    this.wipe(this.dirty ?? [0, 0, 0, 0]);
    this.dirty = null;
    this.list = this.list.filter(({ from, life }) => now - from < life);

    const seen = this.list.filter(({ from }) => now >= from);
    for (const { zone } of seen) {
      const dirty: Zone | "all" | null = this.dirty;
      this.dirty =
        dirty === "all" || !zone
          ? "all"
          : dirty
            ? [
                Math.min(dirty[0], zone[0]),
                Math.min(dirty[1], zone[1]),
                Math.max(dirty[2], zone[2]),
                Math.max(dirty[3], zone[3]),
              ]
            : zone;
    }
    if (seen.length) {
      pen.save();
      for (const element of [...this.closed(), ...this.hidden]) {
        const { left, top, width, height } = element.getBoundingClientRect();
        pen.beginPath();
        pen.rect(box.x, box.y, box.width, box.height);
        if (this.hidden[0] === element) pen.roundRect?.(left, top, width, height, 26);
        else pen.rect(left, top, width, height);
        pen.clip("evenodd");
      }
      for (const { from, life, draw } of seen) {
        const age = now - from;
        pen.save();
        draw(age / life, age / 1_000);
        pen.restore();
      }
      pen.restore();
    }

    this.frame = this.list.length ? requestAnimationFrame(this.paint) : 0;
    if (!this.frame) this.empty();
  };

  /** A spot of light, drawn once then used again. */
  private spot(color: string): HTMLCanvasElement {
    const known = this.glows.get(color);
    if (known) return known;
    const canvas = document.createElement("canvas");
    canvas.width = 64;
    canvas.height = 64;
    const pen = canvas.getContext("2d");
    if (pen) {
      const light = pen.createRadialGradient(32, 32, 0, 32, 32, 32);
      light.addColorStop(0, `${color}ff`);
      light.addColorStop(0.45, `${color}70`);
      light.addColorStop(1, `${color}00`);
      pen.fillStyle = light;
      pen.fillRect(0, 0, 64, 64);
    }
    this.glows.set(color, canvas);
    return canvas;
  }

  private triangle(size: number) {
    const { pen } = this;
    pen.beginPath();
    pen.moveTo(0, -size);
    pen.lineTo(size * 0.95, size * 0.75);
    pen.lineTo(-size * 0.95, size * 0.75);
    pen.closePath();
    pen.fill();
  }

  private disc(x: number, y: number, size: number) {
    this.pen.beginPath();
    this.pen.arc(x, y, size, 0, 7);
    this.pen.fill();
  }

  /* --- Drawn ----------------------------------------------------------------- */

  /** A light that dies away. */
  glow(x: number, y: number, size: number, color = GOLD, life = 420, force = 0.5, delay = 0) {
    const light = this.spot(color);
    this.add(
      life,
      (k) => {
        const reach = size * (1 + k * 0.35);
        this.pen.globalCompositeOperation = "lighter";
        this.pen.globalAlpha = force * (1 - k) ** 2;
        this.pen.drawImage(light, x - reach, y - reach, reach * 2, reach * 2);
      },
      delay,
      around(x, y, size * 1.4),
    );
  }

  /** A circle that opens. */
  ring(x: number, y: number, wide: number, high: number, color = GOLD, life = 480, delay = 0) {
    this.add(
      life,
      (k) => {
        const { pen } = this;
        const reach = 1 + 0.55 * (1 - (1 - k) ** 3);
        pen.globalAlpha = 0.85 * (1 - k);
        pen.strokeStyle = color;
        pen.lineWidth = 3.5 * (1 - k) + 0.5;
        pen.beginPath();
        pen.ellipse(x, y, wide * reach, high * reach, 0, 0, 7);
        pen.stroke();
      },
      delay,
      around(x, y, Math.max(wide, high) * 1.6 + 4),
    );
  }

  /** A little wood dust that rises. */
  dust(x: number, y: number, unit: number, count = 5) {
    for (let i = 0; i < count; i += 1) {
      const angle = between(0, 6.28);
      const speed = between(0.3, 1) * unit;
      const size = between(0.025, 0.055) * unit;
      this.add(
        between(300, 520),
        (k, s) => {
          this.pen.globalAlpha = 0.6 * (1 - k);
          this.pen.fillStyle = "#f0c98a";
          this.disc(
            x + Math.cos(angle) * speed * s * 1.6,
            y + Math.sin(angle) * speed * s - 0.5 * unit * s + 1.4 * unit * s * s,
            size * (1 + k),
          );
        },
        0,
        around(x, y, 1.3 * unit),
      );
    }
  }

  /** The dust pushed from under a heavy piece, all around it. */
  land(x: number, y: number, unit: number, color: string, delay = 0, count = 9) {
    for (let i = 0; i < count; i += 1) {
      const angle = (i / count) * 6.28 + between(-0.25, 0.25);
      const speed = between(0.75, 1.15) * unit;
      const size = between(0.05, 0.09) * unit;
      this.add(
        between(300, 420),
        (k) => {
          const reach = 0.34 * unit + speed * 0.42 * (1 - (1 - k) ** 2);
          this.pen.globalAlpha = 0.55 * (1 - k);
          this.pen.fillStyle = color;
          this.disc(
            x + Math.cos(angle) * reach,
            y + 0.2 * unit + Math.sin(angle) * reach * 0.55,
            size * (1 + k * 0.8),
          );
        },
        delay,
        around(x, y, 1.2 * unit),
      );
    }
  }

  /** Triangles that jump. `colors`: those of what is taken. */
  sparks(x: number, y: number, unit: number, count = 12, colors = [GOLD, CREAM, VIOLET], delay = 0) {
    for (let i = 0; i < count; i += 1) {
      const angle = -Math.PI / 2 + between(-1.25, 1.25);
      const speed = between(2.6, 5.2) * unit;
      const size = between(0.07, 0.13) * unit;
      const spin = between(-9, 9);
      this.add(
        between(520, 820),
        (k, s) => {
          const { pen } = this;
          pen.globalAlpha = Math.min(1, (1 - k) * 2.2);
          pen.translate(
            x + Math.cos(angle) * speed * s,
            y + Math.sin(angle) * speed * s + 7.5 * unit * s * s,
          );
          pen.rotate(spin * s);
          pen.fillStyle = colors[i % colors.length];
          this.triangle(size);
        },
        delay,
        [x - 4.4 * unit, y - 2.2 * unit, x + 4.4 * unit, y + 5 * unit],
      );
    }
  }

  /** A sheaf all around a point: a king, a pawn that arrives. */
  burst(x: number, y: number, unit: number, count = 14, colors = [GOLD, CREAM], delay = 0) {
    for (let i = 0; i < count; i += 1) {
      const angle = (i / count) * 6.28 + between(-0.12, 0.12);
      const speed = between(1.1, 1.75) * unit;
      const size = between(0.07, 0.12) * unit;
      this.add(
        between(520, 720),
        (k) => {
          const { pen } = this;
          const reach = 0.45 * unit + speed * (1 - (1 - k) ** 3);
          pen.globalAlpha = Math.min(1, (1 - k) * 2);
          pen.translate(x + Math.cos(angle) * reach, y + Math.sin(angle) * reach);
          pen.rotate(angle + Math.PI / 2 + k * 2);
          pen.fillStyle = colors[i % colors.length];
          this.triangle(size * (1 - k * 0.4));
        },
        delay,
        around(x, y, 2.5 * unit),
      );
    }
  }

  /** From where a piece is taken to where it goes. */
  trail(
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    unit: number,
    life = 460,
    color = GOLD,
    delay = 0,
  ) {
    const mx = (x1 + x2) / 2;
    const my = Math.min(y1, y2) - 1.1 * unit;
    const at = (t: number) =>
      [
        (1 - t) ** 2 * x1 + 2 * t * (1 - t) * mx + t * t * x2,
        (1 - t) ** 2 * y1 + 2 * t * (1 - t) * my + t * t * y2,
      ] as const;
    this.add(
      life,
      (k) => {
        const { pen } = this;
        const head = Math.min(1, k * 1.7);
        const tail = Math.max(0, k * 1.7 - 0.7);
        pen.globalCompositeOperation = "lighter";
        pen.lineCap = "round";
        pen.strokeStyle = color;
        for (let i = 0; i < 12; i += 1) {
          const part = (i + 1) / 12;
          pen.globalAlpha = 0.6 * (1 - k) * part;
          pen.lineWidth = 0.2 * unit * part;
          pen.beginPath();
          pen.moveTo(...at(tail + ((head - tail) * i) / 12));
          pen.lineTo(...at(tail + (head - tail) * part));
          pen.stroke();
        }
      },
      delay,
      [Math.min(x1, x2) - unit, my - unit, Math.max(x1, x2) + unit, Math.max(y1, y2) + unit],
    );
  }

  /** A straight ray: from the piece that attacks to the king. */
  ray(x1: number, y1: number, x2: number, y2: number, unit: number, life = 900, delay = 0) {
    const color = "#ff4a2e";
    this.add(
      life,
      (k) => {
        const { pen } = this;
        const head = Math.min(1, k * 5);
        const force = Math.min(1, (1 - k) * 2.2);
        pen.lineCap = "round";
        for (const [width, alpha, tint] of [
          [0.3, 0.28, color],
          [0.13, 0.9, color],
          [0.045, 1, "#fff3e6"],
        ] as const) {
          pen.globalAlpha = alpha * force;
          pen.strokeStyle = tint;
          pen.lineWidth = width * unit;
          pen.beginPath();
          pen.moveTo(x1, y1);
          pen.lineTo(x1 + (x2 - x1) * head, y1 + (y2 - y1) * head);
          pen.stroke();
        }
      },
      delay,
      [
        Math.min(x1, x2) - unit,
        Math.min(y1, y2) - unit,
        Math.max(x1, x2) + unit,
        Math.max(y1, y2) + unit,
      ],
    );
  }

  /** « +2 » that rises. The game says the same in its message. */
  words(x: number, y: number, unit: number, text: string, delay = 0) {
    if (!this.canvas || !effectsOn()) return;
    // Drawn once, then the picture grows: outlined text is slow to draw again.
    const size = Math.max(24, 0.62 * unit);
    const picture = document.createElement("canvas");
    const pen = picture.getContext("2d");
    if (!pen) return;
    const family =
      getComputedStyle(this.canvas).getPropertyValue("--font-lilita") || "sans-serif";
    const font = `400 ${size}px ${family}`;
    pen.font = font;
    const width = pen.measureText(text).width + size * 0.6;
    const height = size * 1.6;
    const scale = this.density * 1.2;
    picture.width = Math.ceil(width * scale);
    picture.height = Math.ceil(height * scale);
    pen.scale(scale, scale);
    pen.font = font;
    pen.textAlign = "center";
    pen.textBaseline = "middle";
    pen.lineJoin = "round";
    pen.lineWidth = size * 0.24;
    pen.strokeStyle = "#2a1459";
    pen.strokeText(text, width / 2, height / 2);
    pen.fillStyle = GOLD;
    pen.fillText(text, width / 2, height / 2);

    const { box } = this;
    const cx = Math.max(box.x + width / 2, Math.min(box.x + box.width - width / 2, x));
    this.add(
      1_050,
      (k) => {
        const grown =
          k < 0.18 ? 0.5 + (k / 0.18) * 0.72 : 1.22 - Math.min(1, (k - 0.18) / 0.12) * 0.22;
        this.pen.globalAlpha = Math.min(1, (1 - k) * 3);
        this.pen.translate(cx, y - 0.75 * unit * (1 - (1 - k) ** 2));
        this.pen.scale(grown, grown);
        this.pen.drawImage(picture, -width / 2, -height / 2, width, height);
      },
      delay,
      [cx - width * 0.65, y - 0.75 * unit - height * 0.65, cx + width * 0.65, y + height * 0.65],
    );
  }

  /** Square pixels, as on an old screen, that leave an edge: -1 left, 1 right. */
  pixels(x: number, y: number, cell: number, way: 1 | -1, count: number) {
    for (let i = 0; i < count; i += 1) {
      const vx = way * between(2.6, 8.5) * cell;
      const vy = between(-6.5, -1) * cell;
      const half = cell * between(0.16, 0.3);
      const shift = between(-0.35, 0.35) * cell;
      this.add(
        between(420, 620),
        (k, s) => {
          this.pen.globalAlpha = 0.7 * Math.min(1, (1 - k) * 2.4);
          this.pen.fillStyle = "#14170c";
          this.pen.fillRect(
            Math.round(x + vx * s - half),
            Math.round(y + shift + vy * s + 13 * cell * s * s - half),
            Math.round(half * 2),
            Math.round(half * 2),
          );
        },
        0,
        [x - 6.5 * cell, y - 3.5 * cell, x + 6.5 * cell, y + 7 * cell],
      );
    }
  }

  /** The victory: triangles and a few pieces fall, behind the window of the end. */
  rain(images: readonly HTMLImageElement[] = [], colors: readonly string[] = CONFETTI) {
    const { canvas, box } = this;
    if (!canvas || !effectsOn()) return;
    this.hidden = [...document.querySelectorAll("dialog[open] [data-end], dialog[open][data-end]")];
    // Above the window of the end, which the browser keeps over everything.
    if (canvas.showPopover && !canvas.matches(":popover-open")) {
      canvas.setAttribute("popover", "manual");
      canvas.showPopover();
      this.onEmpty = () => canvas.removeAttribute("popover");
    }
    for (let i = 0; i < (box.width < 700 ? 80 : 140); i += 1) {
      const x = box.x + between(-0.02, 1.02) * box.width;
      const size = between(5, 10);
      const speed = between(0.42, 0.72) * box.height;
      const sway = between(10, 34);
      const phase = between(0, 6);
      const spin = between(-5, 5);
      const image = i % 7 === 0 ? images[i % images.length] : undefined;
      this.add(
        3_400,
        (k, s) => {
          const { pen } = this;
          pen.globalAlpha = Math.min(1, (1 - k) * 4);
          pen.translate(
            x + Math.sin(phase + s * 2.4) * sway,
            box.y - 30 + speed * s + 0.05 * box.height * s * s,
          );
          pen.rotate(spin * s);
          if (image?.complete && image.naturalWidth) {
            const height = size * 4.8 * (image.naturalHeight / image.naturalWidth);
            pen.drawImage(image, -size * 2.4, -height / 2, size * 4.8, height);
          } else {
            pen.scale(1, Math.cos(phase + s * 5) * 0.75 + 0.25 || 0.05);
            pen.fillStyle = colors[i % colors.length];
            this.triangle(size);
          }
        },
        between(0, 900),
        null,
      );
    }
  }
}

/** Over the whole screen: its canvas is in `WoodenFrame`. */
export const effects = new Effects();

/* --- Small gestures of an element ------------------------------------------------
   They use `translate`, `scale` and `rotate`: what the game writes in `transform`
   stays, and nothing moves around it. */

export function animate(
  element: Target,
  frames: Keyframe[],
  duration: number,
  options?: KeyframeAnimationOptions,
) {
  if (effectsOn()) element?.animate(frames, { duration, easing: "ease-out", ...options });
}

export const pop = (element: Target, size = 1.3, duration = 260, delay = 0) =>
  animate(element, [{ scale: 1 }, { scale: size, offset: 0.35 }, { scale: 1 }], duration, {
    delay,
  });

export const hop = (element: Target, high: number, duration: number) =>
  animate(
    element,
    [
      { translate: "0 0" },
      { translate: `0 ${-high}px`, offset: 0.45, easing: "ease-in" },
      { translate: "0 0" },
    ],
    duration,
  );

export const squash = (element: Target, delay = 0) =>
  animate(
    element,
    [
      { scale: "1 1" },
      { scale: "1.08 .9", offset: 0.3 },
      { scale: ".98 1.04", offset: 0.65 },
      { scale: "1 1" },
    ],
    220,
    { delay },
  );

export const shake = (element: Target, reach = 3, delay = 0) =>
  animate(
    element,
    [
      { translate: "0 0" },
      { translate: `${-reach}px ${reach * 0.4}px` },
      { translate: `${reach * 0.8}px ${-reach * 0.3}px` },
      { translate: `${-reach * 0.4}px 0` },
      { translate: "0 0" },
    ],
    260,
    { delay },
  );

/** The king falls, and stays down. */
export const topple = (element: Target, delay = 0) =>
  animate(
    element,
    [
      { rotate: "0deg", easing: "ease-in-out" },
      { rotate: "-9deg", offset: 0.22, easing: "ease-in" },
      { rotate: "90deg", offset: 0.76, easing: "ease-out" },
      { rotate: "81deg", offset: 0.88, easing: "ease-in" },
      { rotate: "88deg" },
    ],
    560,
    { delay, fill: "forwards", easing: "linear" },
  );
