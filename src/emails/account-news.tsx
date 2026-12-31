import { Heading, Link, Section, Text } from "react-email";

import { LEGAL } from "@/lib/legal";
import { GameArenaEmailButton } from "./components/game-arena-email-button";
import { GameArenaEmailLayout } from "./components/game-arena-email-layout";
import { GameArenaEmailNotice } from "./components/game-arena-email-notice";
import { TEXT_STYLES } from "./components/game-arena-email-theme";

interface AccountNewsProps {
  username: string;
  title: string;
  text: string;
  reason: string | null;
  siteUrl: string;
  link?: { url: string; label: string };
}

/** What happened to an account: the words come from lib/mails/kinds.ts. */
export function AccountNews({ username, title, text, reason, siteUrl, link }: AccountNewsProps) {
  return (
    <GameArenaEmailLayout preview={text} dice="violet" siteUrl={siteUrl}>
      <Heading className="ga-ink ga-title" style={TEXT_STYLES.heading}>
        {title}
      </Heading>

      <Text className="ga-ink" style={TEXT_STYLES.text}>
        {username ? `Bonjour ${username},` : "Bonjour,"}
      </Text>

      <Text className="ga-ink" style={TEXT_STYLES.text}>
        {text}
      </Text>

      {reason && <GameArenaEmailNotice title="Pourquoi">{reason}</GameArenaEmailNotice>}

      {link && (
        <Section style={{ margin: "22px 0" }}>
          <GameArenaEmailButton href={link.url}>{link.label}</GameArenaEmailButton>
        </Section>
      )}

      <Text className="ga-muted" style={TEXT_STYLES.helper}>
        Une question&nbsp;? Écris-nous&nbsp;:
      </Text>
      <Link href={`mailto:${LEGAL.contact}`} className="ga-link" style={TEXT_STYLES.link}>
        {LEGAL.contact}
      </Link>

      <Text className="ga-ink" style={TEXT_STYLES.signature}>
        — L&apos;équipe Game Arena
      </Text>
    </GameArenaEmailLayout>
  );
}
