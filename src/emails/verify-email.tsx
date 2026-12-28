import { Heading, Link, Section, Text } from "react-email";
import { GameArenaEmailLayout } from "./components/game-arena-email-layout";
import { GameArenaEmailButton } from "./components/game-arena-email-button";

interface VerifyEmailProps {
  username: string;
  verificationUrl: string;
}

export function VerifyEmail({ username, verificationUrl }: VerifyEmailProps) {
  return (
    <GameArenaEmailLayout preview="Vérifie ton adresse e-mail pour activer ton compte Game Arena.">
      <Heading style={styles.heading}>Vérifie ton e-mail</Heading>

      <Text style={styles.text}>{username ? `Bonjour ${username},` : "Bonjour,"}</Text>

      <Text style={styles.text}>
        Bienvenue sur Game Arena ! Avant de jouer, vérifie ton adresse e-mail
        pour activer ton compte.
      </Text>

      <Section style={styles.buttonSection}>
        <GameArenaEmailButton href={verificationUrl}>
          Vérifier mon e-mail
        </GameArenaEmailButton>
      </Section>

      <Text style={styles.helper}>
        Si le bouton ne fonctionne pas, copie et colle ce lien dans ton
        navigateur :
      </Text>

      <Link href={verificationUrl} style={styles.link}>
        {verificationUrl}
      </Link>

      <Section style={styles.notice}>
        <Text style={styles.noticeTitle}>Tu n&apos;as pas créé ce compte ?</Text>

        <Text style={styles.noticeText}>
          Tu peux ignorer cet e-mail : sans clic sur le lien, le compte ne sera
          pas activé.
        </Text>
      </Section>

      <Text style={styles.signature}>— L&apos;équipe Game Arena</Text>
    </GameArenaEmailLayout>
  );
}

const styles = {
  heading: {
    margin: "0 0 24px",
    fontSize: "28px",
    lineHeight: "36px",
    fontWeight: 600,
    letterSpacing: "-0.02em",
    color: "#0f172a",
  },

  text: {
    margin: "0 0 16px",
    fontSize: "15px",
    lineHeight: "24px",
    color: "#334155",
  },

  buttonSection: {
    margin: "30px 0",
  },

  helper: {
    margin: "0 0 8px",
    fontSize: "13px",
    lineHeight: "20px",
    color: "#64748b",
  },

  link: {
    display: "block",
    fontSize: "12px",
    lineHeight: "18px",
    color: "#0085c2",
    wordBreak: "break-all" as const,
    textDecoration: "none",
  },

  notice: {
    marginTop: "32px",
    padding: "16px",
    border: "1px solid #e2e8f0",
    backgroundColor: "#f8fafc",
  },

  noticeTitle: {
    margin: "0 0 6px",
    fontSize: "13px",
    lineHeight: "18px",
    fontWeight: 600,
    color: "#334155",
  },

  noticeText: {
    margin: 0,
    fontSize: "12px",
    lineHeight: "18px",
    color: "#64748b",
  },

  signature: {
    margin: "28px 0 0",
    fontSize: "14px",
    lineHeight: "20px",
    color: "#334155",
  },
};
