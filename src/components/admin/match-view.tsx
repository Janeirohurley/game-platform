import type { AdminMatch, AdminMatchPlayer } from "@/lib/admin/queries";
import { signedPoints } from "@/components/wallet/wallet-shared";
import { plural } from "@/components/profile/profile-shared";
import { cn } from "cn";
import type { Tone } from "./ui";

export const OUTCOMES: Record<AdminMatchPlayer["outcome"], { label: string; tone: Tone }> = {
  win: { label: "Gagné", tone: "green" },
  loss: { label: "Perdu", tone: "red" },
  draw: { label: "Nul", tone: "grey" },
};

/** « Aline », « un robot », « Aline et 2 autres »; some lines can be missing. */
export function against(match: AdminMatch, me: AdminMatchPlayer | undefined, sign = ""): string {
  const others = match.players.filter((player) => player !== me);
  const missing = match.playerCount - 1 - others.length;
  if (match.playerCount <= 1) return "personne";
  if (others.length === 0) return missing > 1 ? `${missing} joueurs` : "un joueur sans fiche";
  const [first] = others;
  const rest = others.length - 1 + missing;
  return `${first.isBot ? "un robot" : `${sign}${first.name}`}${rest > 0 ? ` et ${plural(rest, "autre")}` : ""}`;
}

export const ratingText = (change: number) => (change === 0 ? "cote sans changement" : `cote ${signedPoints(change)}`);

export function Rating({ change, className }: { change: number; className?: string }) {
  return (
    <span className={cn("tabular-nums", change > 0 ? "text-[#0a7540]" : change < 0 ? "text-[#a92318]" : "text-[#6b6380]", className)}>
      {signedPoints(change)}
    </span>
  );
}


export const winners = (match: AdminMatch) => match.players.filter((player) => player.outcome === "win");

const listed = (players: AdminMatchPlayer[]) => players.map((player) => (player.isBot ? "un robot" : player.name)).join(", ");

/** Who won and against whom, both as text. */
export function sides(match: AdminMatch): { won: string | null; against: string } {
  const won = winners(match);
  const missing = match.playerCount - match.players.length;
  const others = [
    listed(match.players.filter((player) => player.outcome !== "win")),
    missing > 0 ? (missing > 1 ? `${missing} joueurs sans fiche` : "un joueur sans fiche") : "",
  ];
  return { won: won.length ? listed(won) : null, against: others.filter(Boolean).join(", ") || "personne" };
}

/** Nobody won: a draw, or a winner who has no line. */
export const isDraw = (match: AdminMatch) => match.players.some((player) => player.outcome === "draw");
