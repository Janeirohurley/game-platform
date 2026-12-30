import { Figtree, Lilita_One } from "next/font/google";
import { cn } from "cn";

const lilita = Lilita_One({
  variable: "--font-lilita",
  subsets: ["latin"],
  weight: "400",
});

const figtree = Figtree({ subsets: ["latin"] });

/** Figtree for the text, Lilita behind `--font-lilita`. */
export const ARCADE_FONTS = cn(lilita.variable, figtree.className);
