interface GameArenaEmailDiceProps {
  /** Side of one pip, in pixels. The dice is about eight times wider. */
  pip: number;
  body: string;
  pips: string;
  /** Lets the dark mode of the layout repaint it. */
  className?: string;
  align?: "left" | "right";
}

const FACE = [
  [true, false, true],
  [false, true, false],
  [true, false, true],
];

/**
 * The five of the Game Arena logo, drawn with table cells: it shows even
 * when the reader blocks images. Skipped by screen readers and plain text.
 */
export function GameArenaEmailDice({
  pip,
  body,
  pips,
  className,
  align,
}: GameArenaEmailDiceProps) {
  const cell = (color?: string) => ({
    width: `${pip}px`,
    height: `${pip}px`,
    padding: 0,
    fontSize: "0",
    lineHeight: "0",
    borderRadius: `${pip}px`,
    backgroundColor: color,
  });

  return (
    <table
      aria-hidden
      data-skip-in-text={true}
      role="presentation"
      align={align}
      border={0}
      cellPadding="0"
      cellSpacing="0"
      className={className && `${className}-body`}
      style={{
        borderCollapse: "separate",
        backgroundColor: body,
        borderRadius: `${pip * 2}px`,
      }}
    >
      <tbody>
        <tr>
          <td style={{ padding: `${Math.round(pip * 1.1)}px` }}>
            <table
              role="presentation"
              border={0}
              cellPadding="0"
              cellSpacing={Math.round(pip / 4)}
              style={{ borderCollapse: "separate" }}
            >
              <tbody>
                {FACE.map((row, y) => (
                  <tr key={y}>
                    {row.map((on, x) => (
                      <td
                        key={x}
                        width={pip}
                        height={pip}
                        className={on && className ? `${className}-pip` : undefined}
                        style={cell(on ? pips : undefined)}
                      />
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </td>
        </tr>
      </tbody>
    </table>
  );
}
