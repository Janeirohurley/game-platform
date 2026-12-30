/**
 * Colours and fonts of the e-mails: the same as the sign-in screens
 * (auth-shell.tsx, arcade-styles.ts), written as plain values because an
 * e-mail cannot read the variables of the site.
 */
export const COLORS = {
  violet: "#33207a",
  violetSoft: "#d9d0ff",
  card: "#fffdf7",
  ink: "#14102b",
  muted: "#5f5775",
  link: "#4a30a8",
  notice: "#ece7f7",
  yellow: "#fcc62f",
  yellowEdge: "#b87c00",
} as const;

/** Lilita One where web fonts load (Apple Mail), a heavy system font elsewhere. */
export const FONT_DISPLAY =
  "'Lilita One', 'Arial Black', 'Roboto', 'Helvetica Neue', Arial, sans-serif";

export const FONT_TEXT =
  "Figtree, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif";

/** Shared by the three e-mails, so that they stay the same. */
export const TEXT_STYLES = {
  heading: {
    margin: "0 0 18px",
    fontFamily: FONT_DISPLAY,
    fontSize: "30px",
    lineHeight: "36px",
    fontWeight: 700,
    // Lilita One has a single weight: no fake bold on top of it.
    fontSynthesis: "none",
    color: COLORS.ink,
  },
  text: {
    margin: "0 0 14px",
    fontSize: "16px",
    lineHeight: "25px",
    color: COLORS.ink,
    // A long username has no space: without this it widens the whole card.
    wordBreak: "break-word" as const,
  },
  small: {
    margin: "0 0 14px",
    fontSize: "14px",
    lineHeight: "21px",
    color: COLORS.muted,
  },
  helper: {
    margin: "0 0 4px",
    fontSize: "14px",
    lineHeight: "21px",
    color: COLORS.muted,
  },
  link: {
    fontSize: "13px",
    lineHeight: "20px",
    color: COLORS.link,
    textDecoration: "underline",
    wordBreak: "break-all" as const,
  },
  signature: {
    margin: "22px 0 0",
    fontSize: "16px",
    lineHeight: "24px",
    fontWeight: 600,
    color: COLORS.ink,
  },
} as const;
