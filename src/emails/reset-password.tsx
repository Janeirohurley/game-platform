import { Heading, Link, Section, Text } from "react-email";
import { GameArenaEmailLayout } from "./components/game-arena-email-layout";
import { GameArenaEmailButton } from "./components/game-arena-email-button";

interface ResetPasswordProps {
  username: string;
  resetUrl: string;
}

export function ResetPassword({ username, resetUrl }: ResetPasswordProps) {
  return (
    <GameArenaEmailLayout preview="Choisis un nouveau mot de passe pour Game Arena.">
      <Heading style={styles.heading}>Nouveau mot de passe</Heading>

      <Text style={styles.text}>{username ? `Bonjour ${username},` : "Bonjour,"}</Text>

      <Text style={styles.text}>
        Tu as demandé à changer le mot de passe de ton compte Game Arena.
      </Text>

      <Section style={styles.buttonSection}>
        <GameArenaEmailButton href={resetUrl}>
          Changer mon mot de passe
        </GameArenaEmailButton>
      </Section>

      <Text style={styles.text}>
        Ce lien est personnel : ne le partage pas. Si tu n&apos;as rien
        demandé, tu n&apos;as rien à faire.
      </Text>

      <Text style={styles.helper}>
        Si le bouton ne fonctionne pas, copie et colle ce lien dans ton
        navigateur :
      </Text>

      <Link href={resetUrl} style={styles.link}>
        {resetUrl}
      </Link>

      <Section style={styles.securityNotice}>
        <Text style={styles.securityTitle}>Rappel de sécurité</Text>

        <Text style={styles.securityText}>
          Game Arena ne te demandera jamais ton mot de passe par e-mail ou par
          message.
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
    margin: "24px 0 8px",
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

  securityNotice: {
    marginTop: "32px",
    padding: "16px",
    borderLeft: "3px solid #0085c2",
    backgroundColor: "#f8fafc",
  },

  securityTitle: {
    margin: "0 0 6px",
    fontSize: "13px",
    lineHeight: "18px",
    fontWeight: 600,
    color: "#334155",
  },

  securityText: {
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
