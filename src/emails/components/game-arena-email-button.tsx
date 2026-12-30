import { Button } from "react-email";

import { COLORS, FONT_DISPLAY } from "./game-arena-email-theme";

interface GameArenaEmailButtonProps {
  href: string;
  children: string;
}

/**
 * The yellow button of the site. The colour sits on the table cell, not on
 * the link alone: Outlook for Windows only paints the cell.
 */
export function GameArenaEmailButton({
  href,
  children,
}: GameArenaEmailButtonProps) {
  return (
    <table
      role="presentation"
      width="100%"
      border={0}
      cellPadding="0"
      cellSpacing="0"
      style={styles.table}
    >
      <tbody>
        <tr>
          <td align="center" className="ga-yellow" style={styles.cell}>
            <Button href={href} style={styles.button}>
              {children}
            </Button>
          </td>
        </tr>
      </tbody>
    </table>
  );
}

const styles = {
  table: {
    borderCollapse: "separate" as const,
  },

  cell: {
    backgroundColor: COLORS.yellow,
    borderBottom: `5px solid ${COLORS.yellowEdge}`,
    borderRadius: "18px",
  },

  button: {
    display: "block",
    padding: "17px 16px",
    fontFamily: FONT_DISPLAY,
    fontSize: "20px",
    lineHeight: "24px",
    fontWeight: 700,
    fontSynthesis: "none",
    textAlign: "center" as const,
    textDecoration: "none",
    color: COLORS.ink,
  },
};
