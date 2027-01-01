import { Heading, Link, Section, Text } from "react-email";

import { GameArenaEmailLayout } from "./components/game-arena-email-layout";
import { GameArenaEmailButton } from "./components/game-arena-email-button";
import { GameArenaEmailNotice } from "./components/game-arena-email-notice";
import { TEXT_STYLES } from "./components/game-arena-email-theme";

interface SecretCodeProps {
  username: string;
  codeUrl: string;
}

export function SecretCode({ username, codeUrl }: SecretCodeProps) {
  return (
    <GameArenaEmailLayout
      preview="Le lien pour choisir un nouveau code secret Game Arena."
      dice="violet"
      siteUrl={codeUrl}
      phrase="Tes points restent à toi."
    >
      <Heading className="ga-ink ga-title" style={TEXT_STYLES.heading}>
        Ton code secret
      </Heading>

      <Text className="ga-ink" style={TEXT_STYLES.text}>
        {username ? `Bonjour ${username},` : "Bonjour,"}
      </Text>

      <Text className="ga-ink" style={TEXT_STYLES.text}>
        Tu as oublié ton code secret. Choisis-en un autre ici, en restant
        connecté à ton compte.
      </Text>

      <Section style={styles.button}>
        <GameArenaEmailButton href={codeUrl}>
          Choisir un nouveau code
        </GameArenaEmailButton>
      </Section>

      {/* LINK_MS in lib/account/secret-code.ts. */}
      <Text className="ga-muted" style={styles.validity}>
        Ce lien est valable 1 heure.
      </Text>

      <Text className="ga-ink" style={TEXT_STYLES.text}>
        Ce lien est personnel&nbsp;: ne le partage pas. Si tu n&apos;as rien
        demandé, tu n&apos;as rien à faire.
      </Text>

      <GameArenaEmailNotice title="Garde-le pour toi">
        Personne ne te demande ce code&nbsp;: ni un agent, ni le système.
      </GameArenaEmailNotice>

      <Text className="ga-muted" style={TEXT_STYLES.helper}>
        Si le bouton ne fonctionne pas, copie et colle ce lien dans ton
        navigateur&nbsp;:
      </Text>

      <Link href={codeUrl} className="ga-link" style={TEXT_STYLES.link}>
        {codeUrl}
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
