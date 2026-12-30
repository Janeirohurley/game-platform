import type { Metadata } from "next";

import { gameName, getGameBySlug } from "@/lib/games/registry";

/**
 * What a chat or a social network shows under a link of the site. The pictures
 * are in `public/apercus`; those with the name of a player are drawn by
 * `draw.tsx` on a background that waits for it.
 */

/**
 * Pages made by `next build` keep the address known at that moment, and the
 * Docker image is built without one: hence the last resort.
 */
export const SITE_URL =
  process.env.BETTER_AUTH_URL ??
  (process.env.NODE_ENV === "production" ? "https://games.rundinova.com" : "http://localhost:3000");

/** The games that have their pictures: `<slug>.jpg` and `table-<slug>.png`. */
const AT: Record<string, string> = {
  ludo: "au Ludo",
  checkers: "aux Dames",
  tetris: "à Tetris",
  rally: "au Rally",
  chess: "aux Échecs",
  ikibuguzo: "à l’Ikibuguzo",
};

/** « au Ludo ». Undefined for a game without pictures yet. */
export const atGame = (slug: string): string | undefined => (Object.hasOwn(AT, slug) ? AT[slug] : undefined);

type Preview = Pick<Metadata, "openGraph" | "twitter">;

/** The title and the description are those of the page. */
export function preview(url: string, alt: string): Preview {
  const images = [{ url, alt, width: 1200, height: 630 }];
  return {
    openGraph: { type: "website", siteName: "Game Arena", locale: "fr_FR", images },
    twitter: { card: "summary_large_image", images },
  };
}

export const SITE_IMAGE = "/apercus/site.jpg";
export const gamePreviewImage = (slug: string) => (atGame(slug) ? `/apercus/${slug}.jpg` : SITE_IMAGE);

export const SITE_PREVIEW = preview(SITE_IMAGE, "Game Arena : on joue à quoi ?");

export function gamePreview(slug: string): Preview {
  const game = getGameBySlug(slug);
  return game && atGame(slug) ? preview(gamePreviewImage(slug), gameName(game)) : SITE_PREVIEW;
}

/** Width of the characters 32 to 126 in Lilita One, in thousandths of the size. */
const WIDTHS = [
  188, 287, 460, 833, 531, 798, 667, 301, 430, 422, 557, 602, 305, 525, 229, 573, 639, 406, 525, 528, 598, 524, 575,
  500, 570, 565, 277, 277, 484, 580, 450, 584, 867, 655, 594, 561, 616, 493, 472, 621, 644, 429, 462, 620, 435, 907,
  648, 696, 570, 706, 590, 531, 502, 628, 661, 953, 683, 615, 563, 385, 587, 385, 687, 636, 350, 517, 520, 424, 565,
  486, 375, 516, 501, 273, 271, 531, 272, 788, 551, 513, 555, 511, 396, 450, 368, 544, 521, 752, 557, 537, 454, 362,
  628, 362, 459,
];

/**
 * The name as the font can write it. Anything else would be looked for on the
 * servers of Google by `next/og`: usernames only have these letters anyway.
 */
export const drawable = (name: string): string =>
  name.normalize("NFD").replace(/[^ -~]/g, "").trim().slice(0, 24);

/** The largest size, `size` at most, at which the name fits in `room` pixels. */
export function fitSize(name: string, size: number, room: number): number {
  const width = [...name].reduce((sum, letter) => sum + WIDTHS[letter.charCodeAt(0) - 32], 0) / 1000;
  return Math.min(size, Math.floor(room / width));
}
