import { Section, Text } from "react-email";

import { COLORS } from "./game-arena-email-theme";

interface GameArenaEmailNoticeProps {
  title: string;
  children: string;
}

/** Soft violet box for the one thing to remember in the e-mail. */
export function GameArenaEmailNotice({
  title,
  children,
}: GameArenaEmailNoticeProps) {
  return (
    <Section className="ga-notice" style={styles.box}>
      <Text className="ga-ink" style={styles.title}>
        {title}
      </Text>
      <Text className="ga-muted" style={styles.text}>
        {children}
      </Text>
    </Section>
  );
}

const styles = {
  box: {
    margin: "24px 0 18px",
    padding: "14px 18px",
    backgroundColor: COLORS.notice,
    borderCollapse: "separate" as const,
    borderRadius: "16px",
  },

  title: {
    margin: "0 0 2px",
    fontSize: "15px",
    lineHeight: "22px",
    fontWeight: 700,
    color: COLORS.ink,
  },

  text: {
    margin: "0",
    fontSize: "14px",
    lineHeight: "21px",
    color: COLORS.muted,
  },
};
