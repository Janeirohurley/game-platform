import {
  Body,
  Container,
  Head,
  Html,
  Img,
  Preview,
  Section,
  Text,
} from "react-email";
import type { ReactNode } from "react";

import { GameArenaEmailDice } from "./game-arena-email-dice";
import { COLORS, FONT_DISPLAY, FONT_TEXT } from "./game-arena-email-theme";

interface GameArenaEmailLayoutProps {
  preview: string;
  children: ReactNode;
  footerText?: string;
  lang?: string;
  /** Colour of the big dice, the same as on the matching screen of the site. */
  dice?: "cyan" | "orange" | "violet";
  /** Any link to the site: the picture is read from the same address. */
  siteUrl?: string;
  /** Sentence under the card, like on the sign-in screens. */
  phrase?: string;
}

/**
 * Address of the site when an inbox can reach it, else null. A picture on
 * localhost would only show as a broken image, so the e-mail does without.
 */
function publicOrigin(link: string | undefined): string | null {
  if (!link || !URL.canParse(link)) return null;
  const { protocol, hostname, origin } = new URL(link);
  const isPrivate =
    !hostname.includes(".") ||
    /^[\d.]+$/.test(hostname) ||
    /\.(local|localhost|test|internal)$/.test(hostname);
  return protocol === "https:" && !isPrivate ? origin : null;
}

/**
 * Each block is a separate <style>: Gmail drops a whole block when it meets
 * one rule it does not know, and the others must survive.
 */
const WEB_FONTS =
  "@import url('https://fonts.googleapis.com/css2?family=Figtree:wght@400;600;700&family=Lilita+One&display=swap');";

const PHONE = `@media only screen and (max-width: 480px) {
  .ga-pad { padding: 14px 14px 18px !important; }
  .ga-inner { padding: 4px 12px 8px !important; }
  .ga-page { padding-left: 10px !important; padding-right: 10px !important; }
  .ga-title { font-size: 27px !important; line-height: 32px !important; }
  .ga-phrase { font-size: 18px !important; }
}`;

const DARK = `:root { color-scheme: light dark; supported-color-schemes: light dark; }
@media (prefers-color-scheme: dark) {
  .ga-card { background-color: #1a1338 !important; }
  .ga-ink { color: #f6f2ff !important; }
  .ga-muted { color: #beb4dc !important; }
  .ga-link { color: #bfaeff !important; }
  .ga-notice { background-color: #2b2154 !important; }
  .ga-dice-body { background-color: #f6f2ff !important; }
  .ga-dice-pip { background-color: #1a1338 !important; }
}`;

/**
 * The gradients of the site, only for readers that also follow our dark
 * mode. The others (Gmail) recolour texts by themselves but never touch a
 * gradient, which would leave pale letters on the yellow button.
 */
const GRADIENTS = `@media (prefers-color-scheme: light), (prefers-color-scheme: dark) {
  .ga-violet { background-image: radial-gradient(circle at 50% 28%, #4a30a8, #33207a 70%) !important; }
  .ga-yellow { background-image: linear-gradient(#ffd54a, #f6b71c) !important; }
}`;

/** The logo never wears the colour of the big dice, like on the site. */
const LOGO = { cyan: "#ffad4d", orange: "#5bd8f3", violet: "#ffad4d" } as const;

/** Outlook for Windows: fixed width, and no Times New Roman. */
const OUTLOOK =
  "<!--[if mso]><style>.ga-box { width: 560px !important; } table, td, p, a, h1, span { font-family: Arial, sans-serif !important; }</style><![endif]-->";

export function GameArenaEmailLayout({
  preview,
  children,
  footerText = "Tu reçois cet e-mail car cette adresse est liée à un compte Game Arena.",
  lang = "fr",
  dice = "cyan",
  siteUrl,
  phrase = "Trouve quelqu’un. Choisis un jeu. Joue.",
}: GameArenaEmailLayoutProps) {
  const origin = publicOrigin(siteUrl);

  return (
    <Html lang={lang}>
      <Head>
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <meta name="color-scheme" content="light dark" />
        <meta name="supported-color-schemes" content="light dark" />
        <style dangerouslySetInnerHTML={{ __html: WEB_FONTS }} />
        <style dangerouslySetInnerHTML={{ __html: PHONE }} />
        <style dangerouslySetInnerHTML={{ __html: DARK }} />
        <style dangerouslySetInnerHTML={{ __html: GRADIENTS }} />
        <noscript dangerouslySetInnerHTML={{ __html: OUTLOOK }} />
      </Head>

      {/* lang is repeated: Body declares English by itself. */}
      <Body lang={lang} style={styles.body}>
        <Preview>{preview}</Preview>

        <Section
          bgcolor={COLORS.violet}
          className="ga-violet"
          tdClassName="ga-page"
          style={styles.page}
        >
          <Container width={560} className="ga-box" style={styles.box}>
            <table
              role="presentation"
              border={0}
              cellPadding="0"
              cellSpacing="0"
              style={styles.header}
            >
              <tbody>
                <tr>
                  <td style={styles.logo}>
                    <GameArenaEmailDice
                      pip={6}
                      body={LOGO[dice]}
                      pips={COLORS.ink}
                    />
                  </td>
                  <td style={styles.brand}>Game Arena</td>
                </tr>
              </tbody>
            </table>

            {origin ? (
              <Img
                src={`${origin}/email/${dice}.png`}
                alt=""
                width={320}
                style={styles.picture}
              />
            ) : (
              <div style={styles.noPicture} />
            )}

            <Section
              bgcolor={COLORS.card}
              className="ga-card"
              tdClassName="ga-pad"
              style={styles.card}
            >
              <GameArenaEmailDice
                pip={4}
                body={COLORS.ink}
                pips={COLORS.card}
                className="ga-dice"
              />
              <Section tdClassName="ga-inner" style={styles.inner}>
                {children}
              </Section>
              <GameArenaEmailDice
                pip={4}
                body={COLORS.ink}
                pips={COLORS.card}
                className="ga-dice"
                align="right"
              />
            </Section>

            <Text className="ga-phrase" style={styles.phrase}>{phrase}</Text>
            <Text style={styles.footerText}>{footerText}</Text>
            <Text style={styles.footerText}>
              © {new Date().getFullYear()} Game Arena
            </Text>
          </Container>
        </Section>
      </Body>
    </Html>
  );
}

const styles = {
  body: {
    margin: 0,
    padding: 0,
    backgroundColor: COLORS.violet,
    fontFamily: FONT_TEXT,
    color: COLORS.ink,
  },

  page: {
    padding: "26px 16px 34px",
    backgroundColor: COLORS.violet,
  },

  box: {
    width: "100%",
    maxWidth: "560px",
    margin: "0 auto",
  },

  header: {
    margin: "0 0 10px",
  },

  logo: {
    paddingRight: "11px",
  },

  brand: {
    fontFamily: FONT_DISPLAY,
    fontSize: "23px",
    lineHeight: "30px",
    fontWeight: 700,
    fontSynthesis: "none",
    color: "#ffffff",
  },

  picture: {
    width: "320px",
    maxWidth: "86%",
    height: "auto",
    margin: "0 auto",
  },

  noPicture: {
    height: "10px",
    fontSize: "0",
    lineHeight: "10px",
  },

  card: {
    padding: "18px 18px 20px",
    backgroundColor: COLORS.card,
    borderCollapse: "separate" as const,
    borderRadius: "26px",
  },

  inner: {
    padding: "8px 34px 10px",
  },

  phrase: {
    margin: "28px 0 16px",
    fontFamily: FONT_DISPLAY,
    fontSize: "20px",
    lineHeight: "27px",
    fontWeight: 700,
    fontSynthesis: "none",
    textAlign: "center" as const,
    color: "#ffffff",
  },

  footerText: {
    margin: "0 0 6px",
    fontSize: "13px",
    lineHeight: "20px",
    textAlign: "center" as const,
    color: COLORS.violetSoft,
  },
};
