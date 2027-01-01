import { cornersOf, placesOf } from "./pieces";

/*
 * The one function that says where everything is around the board, in pixels of the
 * play zone. Nothing else decides of a place.
 */

/** The wood, in cells: size, centre, and the width of a pawn. The pictures have them too. */
const WOOD: Record<number, { w: number; h: number; cx: number; cy: number; pawn: number }> = {
  4: { w: 16.2, h: 14.9331, cx: 8.1, cy: 7.2301, pawn: 1.62 },
  6: { w: 23.0522, h: 18.3159, cx: 11.5261, cy: 8.9219, pawn: 1.86 },
  8: { w: 22.64, h: 20.7213, cx: 11.32, cy: 10.1244, pawn: 1.86 },
};
/** A cell is that much lower than wide. */
const FLAT = 0.8988;
/** From the centre to the middle of a base, and the angle of each arm in the first place. */
const BASES: Record<number, { far: number; angles: readonly number[] }> = {
  4: { far: 6.3, angles: [-135, -45, 45, 135] },
  6: { far: 7.2, angles: [-60, 0, 60, 120, 180, 240] },
  8: { far: 8.6, angles: [-67.5, -22.5, 22.5, 67.5, 112.5, 157.5, 202.5, 247.5] },
};

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * A card: face above the name (`tall`), beside it (`wide`), with the way of the pawns
 * under both (`full`), or beside it with the cell at the end (`side`). `line`: there is room for the rank and the percentage.
 */
interface Form {
  shape: "tall" | "wide" | "full" | "side";
  face: number;
  /** The height of the cell, or its width for `side`. */
  cell: number;
  body: number;
  line: boolean;
}
const tall = (face: number, cell: number, line = false): Form => ({
  shape: "tall",
  face,
  cell,
  line,
  body: face + (line ? 55 : 40),
});
const wide = (face: number, cell: number): Form => ({
  shape: "wide",
  face,
  cell,
  line: face >= 34,
  body: face + 12,
});
const full = (face: number, cell: number): Form => ({
  shape: "full",
  face,
  cell,
  line: true,
  body: face + 46,
});
const side = (face: number, cell: number): Form => ({
  shape: "side",
  face,
  cell,
  line: false,
  body: face + 10,
});

/** A card in its place. Its height is the one of its body: the cell comes under it, or inside. */
export interface Seat extends Rect, Omit<Form, "body"> {
  place: string;
  /** With the cell. It is always kept free: nothing moves when a cell opens. */
  full: number;
  /** The die of who plays: on the face, or after the name when it has room there. On a
      computer it is with the rest of the turn. */
  die: { size: number; after: boolean } | null;
  /** Where the cell is, from the corner of the card. Null when prisoners are only in the window. */
  room: Rect | null;
}

export interface Layout {
  kind: "upright" | "lying" | "desk";
  /** The width of a cell of the board. */
  u: number;
  wood: (typeof WOOD)[number];
  board: Rect;
  /** By seat, the free ones too. */
  seats: Seat[];
  /** Micro and chat, in the middle at the top of a computer. */
  bar: Rect | null;
  /** What the frame writes under the board of a computer; elsewhere it is in `panel`. */
  foot: Rect | null;
  /** The two rows of buttons; lying down, all of them are in the first. */
  buttons: [Rect, Rect | null];
  /** The size of a button. */
  button: number;
  pot: Rect | null;
  /** The turn. On a computer, it is the card of who plays that goes on. */
  panel: Rect & { way: "row" | "square" | "list"; low: boolean };
  /** Requests and news: over the cards, never on the board nor on the turn. */
  news: Rect;
}

/** How much of a face its die covers. */
export const DIE_OVER = 8;

/** From left to right, above the board then under it. */
const ROWS: Record<number, readonly string[][]> = {
  4: [["hg", "hd"], ["bg", "bd"]],
  6: [["g", "hg", "hd"], ["bg", "bd", "d"]],
  8: [["g2", "hg", "hd", "d1"], ["g1", "bg", "bd", "d2"]],
};
/** Beside the board: from top to bottom, left then right. */
const COLUMNS: Record<number, readonly string[][]> = {
  4: [["hg", "bg"], ["hd", "bd"]],
  6: [["hg", "g", "bg"], ["hd", "d", "bd"]],
  8: [["hg", "g2", "g1", "bg"], ["hd", "d1", "d2", "bd"]],
};

/** Beside a face, « Au départ » keeps its room; above it, the die and the face share the width. */
function dieOf({ shape, face, cell }: Form, w: number): NonNullable<Seat["die"]> {
  if (shape === "tall") return { size: clamp(w - 12 - face + DIE_OVER, 20, 40), after: false };
  const rest = w - 24 - face - (shape === "side" ? cell : 0);
  if (face < 28) return { size: 22, after: true };
  const text = shape === "side" ? 54 : 64;
  return rest >= text + 22
    ? { size: Math.min(rest - text, face, 48), after: true }
    : { size: Math.round(face * 0.66), after: false };
}

const clamp = (value: number, low: number, high: number) =>
  Math.max(low, Math.min(high, value));

export function layoutOf({
  width: W,
  height: H,
  playerCount,
  turns = 0,
  jail,
  left = 1,
  right = 4,
  pot = false,
  bottom = 0,
  turn = true,
  speaker = -1,
  turnHigh = 0,
  bar = false,
}: {
  width: number;
  height: number;
  playerCount: number;
  turns?: number;
  /** The rules have cells. */
  jail: boolean;
  /** How many buttons there are at the top, on each side. */
  left?: number;
  right?: number;
  pot?: boolean;
  /** The height of what the frame writes under the turn. */
  bottom?: number;
  /** Someone plays. */
  turn?: boolean;
  /** On a computer: the seat of who plays, and the height of all that is in their card. */
  speaker?: number;
  turnHigh?: number;
  /** Online: micro and chat. */
  bar?: boolean;
}): Layout {
  const arms = cornersOf(playerCount).length;
  const wood = WOOD[arms];
  const places = placesOf(playerCount, turns);
  const kind = W > H && H < 500 ? "lying" : W >= 900 && W > H * 1.1 ? "desk" : "upright";
  // A phone with five players or more stays clear: its prisoners are in the window of a player.
  const phone = kind === "lying" || (kind === "upright" && W < 600);
  const crowd = phone && playerCount > 4;
  const open = jail && !crowd;
  const highOf = (form: Form) => form.body + (open && form.shape !== "side" ? form.cell : 0);

  const seats: Seat[] = [];
  const put = (place: string, whole: Form, x: number, y: number, w: number) => {
    const { body, ...form } = whole;
    const seat = places.indexOf(place);
    if (seat < 0) return;
    const room = !open
      ? null
      : form.shape === "side"
        ? { x: w - form.cell, y: 0, w: form.cell, h: body }
        : { x: 0, y: body, w, h: form.cell };
    seats[seat] = { ...form, place, x, y, w, h: body, full: body + (room?.y ? room.h : 0), die: kind === "desk" ? null : dieOf(whole, w), room };
  };
  const boardAt = (u: number, x: number, y: number) => ({
    u,
    board: { x, y, w: wood.w * u, h: wood.h * u },
  });

  if (kind === "upright") {
    const button = 44;
    const gap = 6;
    const low = H < 500;
    const small = H < 620;
    const top = 54 + (pot ? 36 : 0);
    const edge = small ? 4 : 10;
    const panel = (turn ? (low ? 52 : small ? 106 : 116) : 0) + bottom;
    const large = W >= 600;
    const forms = crowd
      ? [tall(48, 0, true), tall(44, 0, true), tall(38, 0, true), tall(38, 0), tall(34, 0), tall(30, 0), wide(24, 0)]
      : playerCount <= 4
        ? [...(large ? [wide(64, 52)] : []), wide(46, 42), wide(40, 36), wide(34, 32), side(36, 60), side(34, 56)]
        : [tall(60, 52, true), tall(44, 42), tall(38, 36), tall(34, 34), tall(30, 32), wide(44, 42), wide(36, 36)];
    let u = Math.min((W - 4) / wood.w, 46);
    const left0 = H - top - edge - panel - 20;
    const rest = left0 - wood.h * u;
    const fits = forms.find((form) => 2 * highOf(form) <= rest);
    const form = fits ?? forms[forms.length - 1];
    const high = highOf(form);
    if (!fits) u = Math.max(4, Math.min(u, (left0 - 2 * high) / wood.h));

    const free = Math.max(0, left0 + 20 - wood.h * u - 2 * high);
    const space = clamp(free / 4, 5, 16);
    const margin = Math.max(0, (free - 4 * space) / 2);
    const y0 = top + space / 2 + margin;
    const yBoard = y0 + high + space;
    const between = 5;
    const sides = Math.max(4, (W - 760) / 2);
    ROWS[arms].forEach((row, index) => {
      // Two players: each has the whole line.
      const here = playerCount === 2 ? row.filter((place) => places.includes(place)) : row;
      const w = (W - 2 * sides - (here.length - 1) * between) / here.length;
      here.forEach((place, rank) =>
        put(place, form, sides + rank * (w + between), index ? yBoard + wood.h * u + space : y0, w),
      );
    });
    return {
      kind,
      wood,
      bar: null,
      foot: null,
      ...boardAt(u, (W - wood.w * u) / 2, yBoard),
      seats,
      button,
      buttons: [
        { x: 6, y: 6, w: left * (button + gap) - gap, h: button },
        { x: W - 6 - right * (button + gap) + gap, y: 6, w: right * (button + gap) - gap, h: button },
      ],
      pot: pot ? { x: 6, y: 54, w: W - 12, h: 32 } : null,
      panel: {
        x: sides + 2,
        y: H - edge - panel - margin / 2,
        w: W - 2 * sides - 4,
        h: panel,
        way: "row",
        low,
      },
      news: { x: sides, y: y0, w: W - 2 * sides, h: high },
    };
  }

  if (kind === "lying") {
    const large = W >= 720;
    const panelWide = large ? 186 : 150;
    const cardWide = large ? 104 : 82;
    const edge = 6;
    const gap = 5;
    const u = Math.min(
      (H - 8) / wood.h,
      (W - 2 * cardWide - panelWide - 2 * edge - 2 * gap - 8) / wood.w,
    );
    const total = 2 * cardWide + 2 * gap + wood.w * u + 8 + panelWide;
    const x0 = (W - total) / 2;
    const rows = arms / 2;
    const place = (H - 12) / rows;
    const forms =
      playerCount <= 4
        ? [tall(52, 46), tall(40, 38), tall(34, 34)]
        : [tall(56, 0, true), tall(44, 0, true), tall(34, 0, true), tall(34, 0), tall(30, 0), wide(24, 0)];
    const form = forms.find((one) => highOf(one) <= place - 4) ?? forms[forms.length - 1];
    COLUMNS[arms].forEach((column, index) =>
      column.forEach((name, rank) =>
        put(
          name,
          form,
          index ? x0 + cardWide + 2 * gap + wood.w * u : x0,
          6 + place * rank + (place - highOf(form)) / 2,
          cardWide,
        ),
      ),
    );
    const x = x0 + total - panelWide;
    const columns = large ? 4 : 3;
    const high = Math.ceil((left + right) / columns) * 48;
    const yPot = 6 + high + 2;
    const y = yPot + (pot ? 36 : 4);
    return {
      kind,
      wood,
      bar: null,
      foot: null,
      ...boardAt(u, x0 + cardWide + gap, (H - wood.h * u) / 2),
      seats,
      button: 44,
      buttons: [{ x, y: 6, w: panelWide, h: high - 4 }, null],
      pot: pot ? { x, y: yPot, w: panelWide, h: 32 } : null,
      panel: { x, y, w: panelWide, h: H - y - 6, way: "square", low: H - y - 6 < 180 },
      news: { x: x0, y: 6, w: cardWide, h: place * rows },
    };
  }

  const button = W < 1100 ? 44 : 46;
  const edge = 14;
  const gap = 8;
  const top = bar ? 74 : edge;
  const under = bottom ? bottom + 20 : 24;
  const u = Math.min(
    (H - top - under) / wood.h,
    (W - 2 * (W < 1100 ? 200 : W < 1700 ? 234 : 330)) / wood.w,
  );
  const beside = (W - wood.w * u) / 2;
  const at = boardAt(u, beside, top + (H - top - under - wood.h * u) / 2);
  const cardWide = Math.min(beside - edge - 14, 300);
  // Against the board, not against the edge of the screen.
  const near = Math.min(20, beside - edge - cardWide);
  const xs = [beside - near - cardWide, W - beside + near];
  const first = edge + button + 12;
  const low = H < 640;
  const rows = arms / 2;
  // The largest cards that leave room for the turn of any of them.
  const place = (H - edge - first - (pot ? 48 : 0) - (low ? 200 : 290)) / rows;
  const forms = [
    ...(playerCount <= 4 ? [full(72, 54), full(64, 50), wide(64, 54)] : []),
    wide(52, 46),
    side(46, 84),
    side(40, 76),
  ];
  const form = forms.find((one) => highOf(one) <= place - 10) ?? forms[forms.length - 1];
  const high = highOf(form);
  const corners = cornersOf(playerCount);
  const { far, angles } = BASES[arms];
  const yCentre = at.board.y + wood.cy * u;
  COLUMNS[arms].forEach((column, index) => {
    const from = first + (!index && pot ? 48 : 0);
    const end = H - edge;
    const here = column.filter((name) => places.includes(name));
    const room = end - from - here.length * (high + 10) + 10;
    const highs = here.map((name) =>
      places.indexOf(name) === speaker ? high + Math.min(turnHigh, room) : high,
    );
    // The corners hold the corners of the screen, the others aim at their base.
    const ys = here.map((name, rank) => {
      if (name[0] === "h") return from;
      if (name[0] === "b") return end - highs[rank];
      const angle = (angles[corners.indexOf(name)] * Math.PI) / 180;
      return yCentre + far * Math.sin(angle) * FLAT * u - high / 2;
    });
    for (let i = 0; i < ys.length; i += 1) {
      ys[i] = Math.max(ys[i], i ? ys[i - 1] + highs[i - 1] + 10 : from);
    }
    for (let i = ys.length - 1; i >= 0; i -= 1) {
      ys[i] = Math.min(ys[i], (i < ys.length - 1 ? ys[i + 1] - 10 : end) - highs[i]);
    }
    here.forEach((name, rank) => put(name, form, xs[index], ys[rank], cardWide));
  });
  const card = seats[speaker];
  const column = card && COLUMNS[arms].find((names) => names.includes(card.place))!;
  const next = card && column!
    .map((name) => seats[places.indexOf(name)])
    .find((seat) => seat && seat.y > card.y);
  const panelHigh = card
    ? Math.min(high + turnHigh, (next ? next.y - 10 : H - edge) - card.y)
    : 0;
  // Four buttons are a little wider than the narrowest side.
  const rightGap = Math.min(gap, (beside - edge - 4 - right * button) / Math.max(1, right - 1));
  const rightWide = right * button + (right - 1) * rightGap;
  return {
    kind,
    wood,
    ...at,
    seats,
    button,
    buttons: [
      { x: edge, y: edge, w: 130, h: button },
      { x: W - edge - rightWide, y: edge, w: rightWide, h: button },
    ],
    bar: bar ? { x: W / 2 - 190, y: 7, w: 380, h: 62 } : null,
    foot: bottom ? { x: W / 2 - 260, y: H - 10 - bottom, w: 520, h: bottom } : null,
    pot: pot ? { x: xs[0], y: first, w: cardWide, h: 40 } : null,
    panel: {
      x: card?.x ?? 0,
      y: card?.y ?? 0,
      w: cardWide,
      h: panelHigh,
      way: "list",
      low,
    },
    news: { x: xs[0], y: H - edge - 110, w: cardWide, h: 110 },
  };
}

/** Inside a cell: where each head goes. Never a bar in front of the first row. */
export function headsOf({ w, h }: Rect, total: number) {
  const edge = 6;
  const narrow = h > 40 && w < 70;
  const places = clamp(Math.floor((w - 2 * edge) / (h * 0.62)), narrow ? 3 : 4, 8);
  const step = (w - 2 * edge) / places;
  // In its picture, a pawn takes 63 % of the width and 76 % of the height.
  const size = Math.min(step * 1.75, (h - 9) / 0.76);
  const shown = Math.min(total, 2 * places);
  const heads = Array.from({ length: shown }, (_, index) => {
    const behind = index >= places;
    const last = index % places === places - 1;
    const wide = size * (behind ? 0.94 : 1);
    const x = edge + step * ((index % places) + 0.5 + (behind && !last ? 0.5 : 0));
    const foot = h - 5 - (behind ? h * (narrow ? 0.36 : 0.2) : 0);
    return { x: x - wide / 2, y: foot - wide * 0.91, size: wide, behind };
  });
  return { heads, bars: Array.from({ length: places - 1 }, (_, index) => edge + step * (index + 1)) };
}
