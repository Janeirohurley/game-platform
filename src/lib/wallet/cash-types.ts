/** The kinds of line in the money of the site. Pure: the schema and the screens share it. */
export const CASH_KINDS = ["opening", "sale", "withdrawal", "expense", "income", "agent"] as const;

export type CashKind = (typeof CASH_KINDS)[number];
