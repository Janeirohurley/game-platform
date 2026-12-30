/** Why a player reports another one. Pure: the schema and the screens share it. */
export const REPORT_REASONS = {
  cheating: "Triche",
  insults: "Insultes ou menaces",
  collusion: "Arrangement avec un autre joueur",
  blocking: "Blocage de la partie exprès",
  profile: "Pseudo ou image qui choque",
  other: "Autre chose",
} as const;

export type ReportReason = keyof typeof REPORT_REASONS;

export const REPORT_TEXT_MAX = 500;
