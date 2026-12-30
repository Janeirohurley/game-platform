import { Heading, Link, Section, Text } from "react-email";

import { GameArenaEmailLayout } from "./components/game-arena-email-layout";
import { GameArenaEmailButton } from "./components/game-arena-email-button";
import { GameArenaEmailNotice } from "./components/game-arena-email-notice";
import { TEXT_STYLES } from "./components/game-arena-email-theme";

interface ResetPasswordProps {
  username: string;
  resetUrl: string;
}

export function ResetPassword({ username, resetUrl }: ResetPasswordProps) {
  return (
    <GameArenaEmailLayout
      preview="Choisis un nouveau mot de passe pour Game Arena."
      dice="violet"
      siteUrl={resetUrl}
      phrase="Reviens dans la partie."
    >
      <Heading className="ga-ink ga-title" style={TEXT_STYLES.heading}>
        Nouveau mot de passe
      </Heading>

      <Text className="ga-ink" style={TEXT_STYLES.text}>
        {username ? `Bonjour ${username},` : "Bonjour,"}
      </Text>

      <Text className="ga-ink" style={TEXT_STYLES.text}>
        Tu as demandé à changer le mot de passe de ton compte Game Arena.
      </Text>

      <Section style={styles.button}>
        <GameArenaEmailButton href={resetUrl}>
          Changer mon mot de passe
        </GameArenaEmailButton>
      </Section>

      {/* One hour is Better Auth's default: change it here if
          resetPasswordTokenExpiresIn is ever set in lib/auth.ts. */}
      <Text className="ga-muted" style={styles.validity}>
        Ce lien est valable 1 heure.
      </Text>

      <Text className="ga-ink" style={TEXT_STYLES.text}>
        Ce lien est personnel&nbsp;: ne le partage pas. Si tu n&apos;as rien
        demandé, tu n&apos;as rien à faire.
      </Text>

      <GameArenaEmailNotice title="Rappel de sécurité">
        Game Arena ne te demandera jamais ton mot de passe par e-mail ou par
        message.
      </GameArenaEmailNotice>

      <Text className="ga-muted" style={TEXT_STYLES.helper}>
        Si le bouton ne fonctionne pas, copie et colle ce lien dans ton
        navigateur&nbsp;:
      </Text>

      <Link href={resetUrl} className="ga-link" style={TEXT_STYLES.link}>
        {resetUrl}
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
    margin: "14px 0 18px",
    textAlign: "center" as const,
  },
};
