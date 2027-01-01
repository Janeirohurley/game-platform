import type { MetadataRoute } from "next";

/** Lets a phone put the site on its home screen, and open it without the bars of the browser. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Game Arena",
    short_name: "Game Arena",
    description: "Ludo, Dames, Échecs, Tetris, Rally et Ikibuguzo, seul, à deux ou en ligne.",
    lang: "fr",
    start_url: "/",
    display: "standalone",
    background_color: "#33207a",
    theme_color: "#33207a",
    icons: [{ src: "/game-arena.png", sizes: "180x180", type: "image/png" }],
  };
}
