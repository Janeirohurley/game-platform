import type { MetadataRoute } from "next";

/** Lets a phone put the site on its home screen, and open it without the bars of the browser. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Game Arena",
    short_name: "Game Arena",
    description: "Ludo, Dames, Échecs, Tetris, Rally et Ikibuguzo, seul, à deux ou en ligne.",
    lang: "fr",
    start_url: "/",
    // A link that leaves it shows the bar of the browser again.
    scope: "/",
    display: "standalone",
    // Ikibuguzo is played lying down, the pages are read standing up.
    orientation: "any",
    background_color: "#33207a",
    theme_color: "#33207a",
    categories: ["games"],
    // The die alone, on nothing: a « maskable » one would need a full background.
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
  };
}
