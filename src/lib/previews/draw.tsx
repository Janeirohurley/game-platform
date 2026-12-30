import "server-only";

import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";

import { AVATARS, DEFAULT_AVATAR, isSiteImage } from "@/lib/profile/images";
import { fitSize } from "./preview";

const file = (path: string) => readFile(join(process.cwd(), "public", path));

/** Where each background waits for the name and the face, in pixels. */
const PLACES = {
  table: { color: "#fff", size: 124, room: 530, bottom: 264, face: [616, 112, 230] },
  invitation: { color: "#14102b", size: 112, room: 500, bottom: 256, face: [773, 396, 204] },
} as const;

/** `name` comes from `drawable`. */
export async function drawPreview(
  kind: keyof typeof PLACES,
  background: string,
  name: string,
  avatar: string | null | undefined,
) {
  const { color, size, room, bottom, face } = PLACES[kind];
  // A picture from elsewhere is never fetched: its address is chosen by the player.
  const portrait = avatar && isSiteImage(AVATARS, avatar) ? avatar : DEFAULT_AVATAR;
  const [font, back, head] = await Promise.all([
    file("apercus/lilita-one.ttf"),
    file(`apercus/${background}.png`),
    file(portrait),
  ]);
  const fontSize = fitSize(name, size, room);
  const [left, top, width] = face;

  return new ImageResponse(
    (
      <div style={{ display: "flex", width: 1200, height: 630 }}>
        {/* eslint-disable-next-line @next/next/no-img-element -- drawn into a picture, not a page */}
        <img
          alt=""
          src={`data:image/png;base64,${back.toString("base64")}`}
          width={1200}
          height={630}
          style={{ position: "absolute", left: 0, top: 0 }}
        />
        {/* eslint-disable-next-line @next/next/no-img-element -- same */}
        <img
          alt=""
          src={`data:image/svg+xml;base64,${head.toString("base64")}`}
          width={width}
          height={width}
          style={{ position: "absolute", left, top }}
        />
        <div
          style={{
            position: "absolute",
            left: 64,
            top: bottom - fontSize * 1.02,
            fontSize,
            lineHeight: 1.02,
            whiteSpace: "nowrap",
            color,
          }}
        >
          {name}
        </div>
      </div>
    ),
    {
      width: 1200,
      height: 630,
      fonts: [{ name: "Lilita One", data: font }],
      headers: { "Cache-Control": "public, max-age=300" },
    },
  );
}
