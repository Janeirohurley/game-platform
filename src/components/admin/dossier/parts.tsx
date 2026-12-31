/** The pieces of the file of a player, for its tabs and for its windows. */
import type { ReactNode } from "react";

import { count, Face, GameIcon, gameLabel, type Tone } from "@/components/admin/ui";
import { points, signedPoints } from "@/components/wallet/wallet-shared";
import { several } from "@/lib/admin/dossier";
import type { MatchRow, Outcome } from "@/lib/admin/dossier-queries";
import { formatDate, formatDuration } from "@/lib/admin/format";
import { cn } from "cn";
import { AdminIcon, type AdminIconName } from "../icons";
import s from "./dossier.module.css";
import { OpenButton } from "./windows-context";

/** What comes in, what goes out. */
export const IN = "#5b3fd0";
export const OUT = "#d9630f";

export function Dot({ icon, color }: { icon: AdminIconName; color: string }) {
  return (
    <span className={s.dot} style={{ background: color }}>
      <AdminIcon name={icon} />
    </span>
  );
}

export function Badge({ tone, className, children }: { tone: Tone; className?: string; children: ReactNode }) {
  return <i className={cn(s.pill, s[tone], "not-italic", className)}>{children}</i>;
}

export function Avatar({ image, gone, robot }: { image: string | null; gone?: boolean; robot?: boolean }) {
  return gone || robot ? (
    <span className={cn(s.face, s.gone)}>
      <AdminIcon name={robot ? "robot" : "player"} className="size-5" />
    </span>
  ) : (
    <Face src={image} className={s.face} />
  );
}

export const Amount = ({ value, zero = "0" }: { value: number; zero?: string }) => (
  <b className={cn(s.num, value > 0 && s.plus)}>{value === 0 ? zero : signedPoints(value)}</b>
);

export const RESULTS: Record<Outcome, [Tone, string]> = {
  win: ["green", "Gagné"],
  loss: ["red", "Perdu"],
  draw: ["grey", "Nulle"],
  back: ["grey", "Annulée"],
  live: ["yellow", "En cours"],
  left: ["red", "Retiré"],
};

/** A paid match opens its window; a free one is only a line. */
export function MatchLine({ match }: { match: MatchRow }) {
  const { stake, outcome, net } = match;
  const [tone, label] = RESULTS[outcome];
  const inside = (
    <>
      <GameIcon game={match.gameId} className={s.game} />
      <span className={s.m}>
        <b>
          {gameLabel(match.gameId)} contre {match.against}
        </b>
        <span>
          {[
            formatDate(match.at),
            match.seconds > 0 && formatDuration(match.seconds),
            stake ? `entrée ${count(stake.entry)}, partie n° ${count(stake.number)}` : "gratuite",
            match.rating !== null && `cote ${signedPoints(match.rating)}`,
          ]
            .filter(Boolean)
            .join(", ")}
        </span>
      </span>
      <span className={cn(s.e, s.w)}>
        <Badge tone={tone}>{label}</Badge>
        {stake &&
          (outcome === "left" ? (
            <Amount value={-stake.entry} />
          ) : outcome === "live" ? (
            <b className={s.num}>{count(stake.entry)} en jeu</b>
          ) : (
            <Amount value={net ?? 0} />
          ))}
      </span>
    </>
  );
  return stake ? (
    <OpenButton name="match" arg={stake.id} className={s.row}>
      {inside}
    </OpenButton>
  ) : (
    <div className={s.row}>{inside}</div>
  );
}

export { points, several };
