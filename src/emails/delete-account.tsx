import { Heading, Link, Section, Text } from "react-email";

import { GameArenaEmailLayout } from "./components/game-arena-email-layout";
import { GameArenaEmailButton } from "./components/game-arena-email-button";
import { GameArenaEmailNotice } from "./components/game-arena-email-notice";
import { TEXT_STYLES } from "./components/game-arena-email-theme";
import { LEGAL } from "@/lib/legal";

interface DeleteAccountProps {
  username: string;
  deleteUrl: string;
}

export function DeleteAccount({ username, deleteUrl }: DeleteAccountProps) {
  return (
    <GameArenaEmailLayout
      preview="Confirme que tu veux supprimer ton compte Game Arena."
      dice="orange"
      siteUrl={deleteUrl}
      phrase="La table te garde ta place."
    >
      <Heading className="ga-ink ga-title" style={TEXT_STYLES.heading}>
        Supprimer ton compte
      </Heading>

      <Text className="ga-ink" style={TEXT_STYLES.text}>
        {username ? `Bonjour ${username},` : "Bonjour,"}
      </Text>

      <Text className="ga-ink" style={TEXT_STYLES.text}>
        Tu as demandé à supprimer ton compte Game Arena. Il faut encore
        confirmer.
      </Text>

      <Section style={styles.button}>
        <GameArenaEmailButton href={deleteUrl}>
          Supprimer mon compte
        </GameArenaEmailButton>
      </Section>

      {/* LINK_MS in lib/account/deletion.ts. */}
      <Text className="ga-muted" style={styles.validity}>
        Ce lien est valable 1 heure.
      </Text>

      <Text className="ga-ink" style={TEXT_STYLES.text}>
        Ce lien est personnel&nbsp;: ne le partage pas. Si tu n&apos;as rien
        demandé, tu n&apos;as rien à faire.
      </Text>

      <GameArenaEmailNotice title="Tu peux changer d’avis">
        {`Ton compte attend d’abord ${LEGAL.deletionDays} jours, avec tes points. Reconnecte-toi avant la fin pour le garder.`}
      </GameArenaEmailNotice>

      <Text className="ga-muted" style={TEXT_STYLES.helper}>
        Si le bouton ne fonctionne pas, copie et colle ce lien dans ton
        navigateur&nbsp;:
      </Text>

      <Link href={deleteUrl} className="ga-link" style={TEXT_STYLES.link}>
        {deleteUrl}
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
