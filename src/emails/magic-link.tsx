import { Heading, Link, Section, Text } from "react-email";

import { GameArenaEmailLayout } from "./components/game-arena-email-layout";
import { GameArenaEmailButton } from "./components/game-arena-email-button";
import { GameArenaEmailNotice } from "./components/game-arena-email-notice";
import { TEXT_STYLES } from "./components/game-arena-email-theme";

interface MagicLinkEmailProps {
  url: string;
  /** Present on first registration only. */
  username?: string;
}

export function MagicLinkEmail({ url, username }: MagicLinkEmailProps) {
  return (
    <GameArenaEmailLayout
      preview="Ton lien de connexion à Game Arena — valable 10 minutes."
      footerText="Tu reçois cet e-mail car une connexion à Game Arena a été demandée pour cette adresse."
      dice="cyan"
      siteUrl={url}
    >
      <Heading className="ga-ink ga-title" style={TEXT_STYLES.heading}>
        Connexion à Game&nbsp;Arena
      </Heading>

      <Text className="ga-ink" style={TEXT_STYLES.text}>
        {username ? `Bonjour ${username},` : "Bonjour,"}
      </Text>

      <Text className="ga-ink" style={TEXT_STYLES.text}>
        Clique sur le bouton ci-dessous pour te connecter à Game Arena. Ton
        compte sera créé automatiquement si tu n&apos;en as pas encore.
      </Text>

      <Section style={styles.button}>
        <GameArenaEmailButton href={url}>Me connecter</GameArenaEmailButton>
      </Section>

      <GameArenaEmailNotice title="Ce lien expire dans 10 minutes">
        Il ne peut être utilisé qu&apos;une seule fois.
      </GameArenaEmailNotice>

      <Text className="ga-muted" style={TEXT_STYLES.small}>
        Si tu n&apos;es pas à l&apos;origine de cette demande, tu peux ignorer
        cet e-mail&nbsp;: aucun accès ne sera donné sans un clic sur le lien.
      </Text>

      <Text className="ga-muted" style={TEXT_STYLES.helper}>
        Si le bouton ne fonctionne pas, copie et colle ce lien dans ton
        navigateur&nbsp;:
      </Text>

      <Link href={url} className="ga-link" style={TEXT_STYLES.link}>
        {url}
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
};
