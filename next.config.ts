import type { NextConfig } from "next";

import { version } from "./package.json";

const nextConfig: NextConfig = {
  /**
   * `game-platform` is its own git repository, but the workspace root above
   * it also has a `package-lock.json`. Without pinning the root, Turbopack
   * walks up, ignores that lockfile (outside the git repo) and warns on
   * every boot. Pinning it to this directory keeps resolution local.
   *
   * `process.cwd()` rather than `__dirname`: `next.config.ts` is loaded
   * either as CJS or as a native ESM import depending on the Node version,
   * and `__dirname` does not exist in the ESM path.
   */
  turbopack: {
    root: process.cwd(),
  },

  /**
   * Emit `.next/standalone`: a self-contained server with only the traced
   * dependencies. The Docker runner stage copies it instead of reinstalling
   * node_modules, which is what keeps the runtime image small.
   */
  output: "standalone",

  /** The version on screen is the one of the code it was built from. */
  env: { NEXT_PUBLIC_VERSION: version },

  /** A game is presented where it is prepared: it has no page of its own. */
  async redirects() {
    return [
      { source: "/games/:slug", destination: "/games/:slug/prepare", permanent: false },
    ];
  },

  /**
   * Pictures, sounds and 3D models keep their name when they change: a day
   * without asking again, then the old one while the new one comes. Without
   * this, each reload asks the server again for every one of them.
   */
  async headers() {
    const kept = [
      { key: "Cache-Control", value: "public, max-age=86400, stale-while-revalidate=604800" },
    ];
    return [
      { source: "/:path*.:type(png|jpg|jpeg|webp|svg|mp3|ogg|wav|glb|exr|ktx2|wasm|ttf)", headers: kept },
      // Its programs too: Stockfish and Draco.
      { source: "/chess/:path*", headers: kept },
    ];
  },

  /** In development only: the phones and computers of the same Wi-Fi. */
  allowedDevOrigins: ["10.*.*.*", "192.168.*.*"],
};

export default nextConfig;
