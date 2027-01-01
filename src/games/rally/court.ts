import { PADDLE_RANGE } from "./engine/constants";

/**
 * Where a point of the game (metres, as in `engine/`) falls on the pictures of
 * the hall. No rule here.
 *
 * These numbers are the two cameras the pictures were rendered with: they
 * change only with the pictures. W, H: size. F: focal length. cy, cz: place of
 * the camera. angle: degrees downwards.
 */
function camera(name: "haut" | "large", W: number, H: number, F: number, dy: number, angle: number, cy: number, cz: number) {
  const a = (angle * Math.PI) / 180;
  return { name, W, H, F, dy, cy, cz, sin: Math.sin(a), cos: Math.cos(a) };
}
export type CourtCamera = ReturnType<typeof camera>;

export const CAMERAS = {
  haut: camera("haut", 1000, 1300, 930, 0, 48, 11.224028, 9.367828),
  large: camera("large", 1600, 1000, 1000, -40, 31, 7.824518, 11.657475),
};

/** k: how many pixels of the picture a metre takes there. */
export function project(v: CourtCamera, x: number, y: number, z: number) {
  const h = y - v.cy;
  const p = z - v.cz;
  const k = v.F / (-h * v.sin - p * v.cos);
  return {
    x: v.W / 2 + x * k,
    y: v.H / 2 - (h * v.cos - p * v.sin) * k + v.dy,
    k,
  };
}

export interface CourtView {
  camera: CourtCamera;
  /** Pixels of the screen for one of the picture, and its corner. */
  scale: number;
  x: number;
  y: number;
  /** How far the floor is seen, towards the reader and sideways. */
  floor: number;
  aside: number;
  /** Where the free area ends. */
  bottom: number;
  /** How far the hall may move up to show a ball lost on the reader's side. */
  rise: number;
}

/** Taller than any commands: an open panel, that hides the hall behind it. */
const PANEL = 160;

/**
 * The table and both paddles fit in the free area, and the picture always
 * covers what is seen of the hall. With too little room, the far side stays
 * and the near one is cut.
 */
export function frameCourt(
  width: number,
  height: number,
  free: { left: number; top: number; width: number; height: number },
): CourtView {
  const v = width > height ? CAMERAS.large : CAMERAS.haut;
  const edge = v === CAMERAS.haut ? 2.95 : 3.3;
  const left = project(v, -edge, 1.5, 4.45);
  const right = project(v, edge, 1.5, 4.45);
  const far = project(v, 0, 1.5 - 0.26 * v.cos, -4.45 + 0.26 * v.sin);
  const top = far.y - 0.9 * far.k;
  const bottom = project(v, 0, 1.5 - 1.12 * v.cos, 4.45 + 1.12 * v.sin).y;
  const end = free.top + free.height;
  const seen = height - end > PANEL ? end : height;
  const scale = Math.max(
    width / v.W,
    seen / v.H,
    free.top / top,
    Math.min(free.width / (right.x - left.x), free.height / (bottom - top)),
  );
  const within = (n: number, min: number) => Math.max(min, Math.min(0, n));
  const y = within(
    free.top + Math.max(0, free.height - (bottom - top) * scale) / 2 - top * scale,
    seen - v.H * scale,
  );
  const x = within(
    free.left + free.width / 2 - (v.W / 2) * scale,
    width - v.W * scale,
  );
  const floorAt = (z: number) => project(v, 0, 0, z).y * scale + y;
  let floor = 5.4;
  while (floor < 6 && floorAt(floor) < free.top + free.height - 30) floor += 0.05;

  return {
    camera: v,
    scale,
    x,
    y,
    floor,
    bottom: end,
    aside: Math.min(3.2, width / 2 / (project(v, 0, 0, floor).k * scale) - 0.35),
    rise: Math.max(seen - v.H * scale - y, Math.min(0, height - 26 - floorAt(floor))),
  };
}

/** The whole table is crossed with a little more than half the screen. */
const GLIDE = 1.6;

/** A finger that slides moves the paddle by as much, wherever it was put. */
export const glide = (dx: number, width: number) =>
  (dx / width) * 2 * PADDLE_RANGE * GLIDE;

/** The top of the table on the picture, to cut it out. */
export function tableOutline(v: CourtCamera): string {
  const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, z]) => {
    const p = project(v, x * 2.33, 0.82, z * 4.03);
    return `${((p.x / v.W) * 100).toFixed(2)}% ${((p.y / v.H) * 100).toFixed(2)}%`;
  });
  return `polygon(${corners.join(", ")})`;
}
