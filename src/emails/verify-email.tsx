import { Heading, Link, Section, Text } from "react-email";

import { GameArenaEmailLayout } from "./components/game-arena-email-layout";
import { GameArenaEmailButton } from "./components/game-arena-email-button";
import { GameArenaEmailNotice } from "./components/game-arena-email-notice";
import { TEXT_STYLES } from "./components/game-arena-email-theme";

interface VerifyEmailProps {
  username: string;
  verificationUrl: string;
}

export function VerifyEmail({ username, verificationUrl }: VerifyEmailProps) {
  return (
    <GameArenaEmailLayout
      preview="Vérifie ton adresse e-mail pour activer ton compte Game Arena."
      dice="orange"
      siteUrl={verificationUrl}
      phrase="Encore une étape avant de jouer."
    >
      <Heading className="ga-ink ga-title" style={TEXT_STYLES.heading}>
        Vérifie ton e-mail
      </Heading>

      <Text className="ga-ink" style={TEXT_STYLES.text}>
        {username ? `Bonjour ${username},` : "Bonjour,"}
      </Text>

      <Text className="ga-ink" style={TEXT_STYLES.text}>
        Bienvenue sur Game Arena&nbsp;! Avant de jouer, vérifie ton adresse e-mail
        pour activer ton compte.
      </Text>

      <Section style={styles.button}>
        <GameArenaEmailButton href={verificationUrl}>
          Vérifier mon e-mail
        </GameArenaEmailButton>
      </Section>

      {/* One hour is Better Auth's default: change it here if
          emailVerification.expiresIn is ever set in lib/auth.ts. */}
      <Text className="ga-muted" style={styles.validity}>
        Ce lien est valable 1 heure.
      </Text>

      <GameArenaEmailNotice title="Tu n&apos;as pas créé ce compte&nbsp;?">
        Tu peux ignorer cet e-mail&nbsp;: sans clic sur le lien, le compte ne sera
        pas activé.
      </GameArenaEmailNotice>

      <Text className="ga-muted" style={TEXT_STYLES.helper}>
        Si le bouton ne fonctionne pas, copie et colle ce lien dans ton
        navigateur&nbsp;:
      </Text>

      <Link
        href={verificationUrl}
        className="ga-link"
        style={TEXT_STYLES.link}
      >
        {verificationUrl}
      </Link>

      <Text className="ga-ink" style={TEXT_STYLES.signature}>
        — L&apos;équipe Game Arena
      </Text>
    </GameArenaEmailLayout>
  );
}

const styles = {
  button: {
    margin: "22px 0 0",
  },

  validity: {
    ...TEXT_STYLES.small,
    margin: "14px 0 0",
    textAlign: "center" as const,
  },
};
