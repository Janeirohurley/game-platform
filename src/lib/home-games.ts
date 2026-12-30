import type { ScreenPainter } from "@/components/controller-viewer";
import {
  gameName,
  getGameById,
  playersLabel,
  type GameId,
} from "@/lib/games/registry";

type Context = CanvasRenderingContext2D;

export interface HomeGame {
  slug: string;
  image: string;
  name: string;
  playLabel: string;
  players: string;
}

/** At most six: the controller is a shortcut, `/games` shows everything. */
const LABELS: ReadonlyArray<{ id: GameId; playLabel: string }> = [
  { id: "ludo", playLabel: "Jouer au Ludo" },
  { id: "checkers", playLabel: "Jouer aux Dames" },
  { id: "rally", playLabel: "Jouer à Rally" },
  { id: "chess", playLabel: "Jouer aux Échecs" },
  { id: "tetris", playLabel: "Jouer à Tetris" },
  { id: "ikibuguzo", playLabel: "Jouer à l’Ikibuguzo" },
];

/** The drawing of the box, everywhere the game shows. */
const BOX_ART: Partial<Record<GameId, string>> = {
  rally: "/boxes/rally.svg",
  ikibuguzo: "/boxes/ikibuguzo.svg",
};

/** Order shared with the palettes of `lib/controller-config.ts`. */
export const HOME_GAMES: readonly HomeGame[] = LABELS.map(
  ({ id, playLabel }) => {
    const game = getGameById(id);
    if (!game) throw new Error(`Unknown home game: ${id}`);

    return {
      slug: game.slug,
      image: BOX_ART[id] ?? `/home/${game.slug}.svg`,
      name: gameName(game),
      playLabel,
      players: playersLabel(game),
    };
  },
);

/* Boards shown on the touchpad --------------------------------------------- */

function disc(c: Context, x: number, y: number, r: number, color: string) {
  c.fillStyle = "rgba(0,0,0,.35)";
  c.beginPath();
  c.arc(x, y + r * 0.18, r, 0, Math.PI * 2);
  c.fill();

  c.fillStyle = color;
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
  c.fill();

  c.strokeStyle = "rgba(255,255,255,.55)";
  c.lineWidth = r * 0.14;
  c.beginPath();
  c.arc(x, y, r * 0.62, 0, Math.PI * 2);
  c.stroke();
}

function checkerboard(
  c: Context,
  w: number,
  h: number,
  cell: number,
  dark: string,
  light: string,
) {
  for (let row = 0; row * cell < h; row += 1) {
    for (let column = 0; column * cell < w; column += 1) {
      c.fillStyle = (row + column) % 2 ? dark : light;
      c.fillRect(column * cell, row * cell, cell, cell);
    }
  }
}

const GREEN = "#12a35a";
const YELLOW = "#f6b71c";
const RED = "#e23a2b";
const BLUE = "#1f7fe0";

function pawn(c: Context, x: number, y: number, size: number, color: string) {
  c.save();
  c.translate(x, y);
  c.scale(size, size);

  c.fillStyle = "rgba(0,0,0,.3)";
  c.beginPath();
  c.ellipse(0, 0.42, 0.42, 0.13, 0, 0, Math.PI * 2);
  c.fill();

  c.fillStyle = color;
  c.strokeStyle = "rgba(0,0,0,.35)";
  c.lineWidth = 0.04;
  c.beginPath();
  c.moveTo(-0.13, -0.3);
  c.quadraticCurveTo(-0.14, 0.15, -0.38, 0.36);
  c.quadraticCurveTo(0, 0.6, 0.38, 0.36);
  c.quadraticCurveTo(0.14, 0.15, 0.13, -0.3);
  c.closePath();
  c.fill();
  c.stroke();

  c.beginPath();
  c.arc(0, -0.45, 0.27, 0, Math.PI * 2);
  c.fill();
  c.stroke();

  c.fillStyle = "rgba(255,255,255,.6)";
  c.beginPath();
  c.arc(-0.08, -0.54, 0.07, 0, Math.PI * 2);
  c.fill();
  c.restore();
}

/** Close-up of the middle of the board. Unit: one cell, origin: center. */
function ludo(c: Context, w: number, h: number) {
  c.fillStyle = "#ffffff";
  c.fillRect(0, 0, w, h);
  c.translate(w / 2, h * 0.47);
  c.rotate(-0.08);
  c.scale(72, 72);

  const cells = (
    color: string,
    x: number,
    y: number,
    width: number,
    height: number,
  ) => {
    c.fillStyle = color;
    c.fillRect(x, y, width, height);
  };

  cells(GREEN, -6.5, -0.5, 5, 1);
  cells(BLUE, 1.5, -0.5, 5, 1);
  cells(YELLOW, -0.5, -6.5, 1, 5);
  cells(RED, -0.5, 1.5, 1, 5);
  cells(GREEN, -6.5, -1.5, 1, 1);
  cells(BLUE, 5.5, 0.5, 1, 1);

  c.strokeStyle = "#b9b4c9";
  c.lineWidth = 0.04;
  for (let i = -7.5; i <= 7.5; i += 1) {
    for (let j = -1.5; j <= 0.5; j += 1) {
      c.strokeRect(i, j, 1, 1);
      c.strokeRect(j, i, 1, 1);
    }
  }

  // Homes, with the corner of their white box.
  for (const [x, y, color] of [
    [-1, -1, GREEN],
    [1, -1, YELLOW],
    [-1, 1, RED],
    [1, 1, BLUE],
  ] as const) {
    c.save();
    c.scale(x, y);
    cells(color, 1.5, 1.5, 6, 6);
    c.fillStyle = "#ffffff";
    c.beginPath();
    c.roundRect(2.4, 2.4, 4.2, 4.2, 0.7);
    c.fill();
    c.fillStyle = color;
    c.beginPath();
    c.arc(3.6, 3.6, 0.65, 0, Math.PI * 2);
    c.arc(5.4, 3.6, 0.65, 0, Math.PI * 2);
    c.fill();
    c.restore();
  }

  [YELLOW, BLUE, RED, GREEN].forEach((color, index) => {
    c.save();
    c.rotate((index * Math.PI) / 2);
    c.fillStyle = color;
    c.beginPath();
    c.moveTo(0, 0);
    c.lineTo(-1.5, -1.5);
    c.lineTo(1.5, -1.5);
    c.fill();
    c.restore();
  });

  c.fillStyle = "#8d889c";
  c.font = "0.8px sans-serif";
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.fillText("★", -5, 1.05);
  c.fillText("★", 5, -0.95);

  pawn(c, 0, -2.1, 1.25, YELLOW);
  pawn(c, -5, -1, 1.25, RED);
  pawn(c, -3, -1, 1.25, GREEN);
  pawn(c, 3, -1, 1.25, YELLOW);
  pawn(c, -4, 1, 1.25, GREEN);
  pawn(c, 5, 0.6, 1.25, BLUE);
}

function checkers(c: Context, w: number, h: number) {
  const cell = h / 4;
  checkerboard(c, w, h, cell, "#6a3b20", "#e9d09a");

  for (const [column, row, color] of [
    [1, 0, "#c62f24"],
    [3, 0, "#c62f24"],
    [7, 0, "#c62f24"],
    [0, 1, "#c62f24"],
    [2, 1, "#c62f24"],
    [6, 1, "#c62f24"],
    [1, 2, "#f6ecd2"],
    [7, 2, "#c62f24"],
    [2, 3, "#f6ecd2"],
    [4, 3, "#f6ecd2"],
    [6, 3, "#f6ecd2"],
  ] as const) {
    disc(c, (column + 0.5) * cell, (row + 0.5) * cell, cell * 0.36, color);
  }
}

type Board = ((c: Context, w: number, h: number) => void) & {
  art?: HTMLImageElement | null;
};

/** Same drawing as the box. `ratio`: its width for a height of 1. */
function box(src: string | undefined, ratio: number, color: string): Board {
  const art = typeof Image === "undefined" ? null : new Image();
  if (art && src) art.src = src;

  const board: Board = (c, w, h) => {
    c.fillStyle = color;
    c.fillRect(0, 0, w, h);
    if (!art?.naturalWidth) return;
    const height = h * 1.2;
    const width = height * ratio;
    c.drawImage(art, (w - width) / 2, (h - height) / 2, width, height);
  };
  board.art = art;
  return board;
}
const rally = box(BOX_ART.rally, 200 / 160, "#d95f14");
const ikibuguzo = box(BOX_ART.ikibuguzo, 200 / 176, "#0e6673");

function chess(c: Context, w: number, h: number) {
  const cell = h / 4;
  const left = w / 2 - 4 * cell;

  // One extra column on each side fills the edges.
  c.translate(left - 2 * cell, 0);
  checkerboard(c, w + 4 * cell, h, cell, "#3f5a4a", "#ecebd8");
  c.translate(2 * cell, 0);

  c.font = `${cell * 0.86}px serif`;
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.lineWidth = 6;
  c.lineJoin = "round";
  c.strokeStyle = "#14102b";

  const row = (pieces: string, y: number, fill: string) => {
    c.fillStyle = fill;

    [...pieces].forEach((piece, column) => {
      const x = (column + 0.5) * cell;
      // U+FE0E: text glyph, never the emoji version.
      c.strokeText(`${piece}\uFE0E`, x, y);
      c.fillText(`${piece}\uFE0E`, x, y);
    });
  };

  row("♜♞♝♛♚♝♞♜", cell * 0.55, "#14102b");
  row("♟♟♟♟♟♟♟♟", cell * 2.55, "#ffffff");
}

function tetris(c: Context, w: number, h: number) {
  const cell = h / 13;
  const columns = Math.ceil(w / cell);

  c.fillStyle = "#9dab86";
  c.fillRect(0, 0, w, h);

  c.strokeStyle = "rgba(13,15,8,.14)";
  c.lineWidth = 2;
  for (let column = 0; column < columns; column += 1) {
    for (let row = 0; row < 13; row += 1) {
      c.strokeRect(column * cell, row * cell, cell, cell);
    }
  }

  const block = (column: number, row: number) => {
    c.fillStyle = "#0d0f08";
    c.fillRect(column * cell + 2, row * cell + 2, cell - 4, cell - 4);
  };

  const stack = [
    0, 0, 0, 4, 2, 2, 1, 0, 1, 1, 0, 1, 2, 2, 1, 0, 1, 1, 1, 2, 3, 4, 4, 0,
  ];
  stack.forEach((height, column) => {
    for (let i = 1; i <= height; i += 1) block(column, 13 - i);
  });

  for (const [column, row] of [
    [4, 1],
    [5, 1],
    [6, 1],
    [5, 2],
    [20, 2],
    [21, 2],
    [19, 3],
    [20, 3],
  ]) {
    block(column, row);
  }
}

function pill(
  c: Context,
  text: string,
  y: number,
  size: number,
  font: string,
) {
  c.font = `${size}px ${font}`;
  c.textAlign = "center";
  c.textBaseline = "middle";

  const width = c.measureText(text).width + size * 1.1;
  const height = size * 1.45;
  const x = c.canvas.width / 2;

  c.fillStyle = "rgba(20,16,43,.92)";
  c.beginPath();
  c.roundRect(x - width / 2, y - height / 2, width, height, height / 2);
  c.fill();

  c.fillStyle = "#ffffff";
  c.fillText(text, x, y + size * 0.04);
}

const BOARDS: Board[] = [ludo, checkers, rally, chess, tetris, ikibuguzo];

export const HOME_SCREENS: readonly ScreenPainter[] = HOME_GAMES.map(
  ({ name, players }, index): ScreenPainter => {
    const paint: ScreenPainter = (c, w, h, style) => {
      c.save();
      BOARDS[index](c, w, h);
      c.restore();

      c.fillStyle = "rgba(0,0,0,.28)";
      c.fillRect(0, 0, w, h);

      pill(c, name, h * 0.5, 96, style.getPropertyValue("--font-lilita"));
      pill(c, players, h * 0.74, 38, style.fontFamily);

      // The picture may arrive after the first drawing.
      const { art } = BOARDS[index];
      if (art && !art.complete) {
        art.addEventListener("load", () => paint(c, w, h, style), {
          once: true,
        });
      }
    };
    return paint;
  },
);
