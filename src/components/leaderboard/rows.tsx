/* eslint-disable @next/next/no-img-element -- small drawings, and faces from any address on the web */
import Link from "next/link";
import { Lock } from "lucide-react";

import { FOCUS } from "@/components/arcade-styles";
import { Face, FOCUS_CARD, plural } from "@/components/profile/profile-shared";
import type { Row } from "@/lib/leaderboard/board";
import { count } from "@/components/wallet/wallet-shared";
import { cn } from "cn";
import s from "./leaderboard.module.css";

const nameOf = ({ me, hidden, name }: Row) =>
  me ? (hidden ? "Toi, en privé" : "Toi") : hidden ? "Joueur en privé" : name;

function Name({ row, className }: { row: Row; className: string }) {
  if (row.me || !row.username) return <b className={className}>{nameOf(row)}</b>;
  return (
    <Link href={`/profile/${row.username}`} title={row.name ?? undefined} className={className}>
      {nameOf(row)}
    </Link>
  );
}

const Picture = ({ row }: { row: Row }) =>
  row.hidden && !row.me ? (
    <span className={s.locked}>
      <Lock aria-hidden="true" />
    </span>
  ) : (
    <Face src={row.avatarUrl} />
  );

function Trophies({ value, white, className }: { value: number; white?: boolean; className: string }) {
  return (
    <span className={className}>
      <img src={white ? "/pieces/trophee-blanc.svg" : "/pieces/trophee.svg"} alt="" />
      <span>{count(value)}</span>
      <span className="sr-only"> {value > 1 ? "trophées" : "trophée"}</span>
    </span>
  );
}

function Move({ move }: { move: Row["move"] }) {
  if (move === null) return null;
  if (move === "new") return <span className={cn(s.move, s.new)}>nouveau</span>;
  if (move === 0)
    return (
      <span className={cn(s.move, s.same)}>
        <span aria-hidden="true">=</span>
        <span className="sr-only">Même place qu’hier</span>
      </span>
    );
  const up = move > 0;
  const places = Math.abs(move);
  return (
    <span className={cn(s.move, up ? s.up : s.down)}>
      <svg viewBox="0 0 12 8" fill="currentColor" aria-hidden="true">
        <path d={up ? "M0 7.5L6 .5L12 7.5Z" : "M0 .5L6 7.5L12 .5Z"} />
      </svg>
      <span aria-hidden="true">{places}</span>
      <span className="sr-only">
        {plural(places, "place")} {up ? "gagnée" : "perdue"}
        {places > 1 && "s"}
      </span>
    </span>
  );
}

/** What is inside a line, in the list or alone below it. */
export function Line({ row, behind = 0 }: { row: Row; behind?: number }) {
  return (
    <>
      <span className={s.rank} aria-hidden="true">
        {row.rank}
      </span>
      <span className={s.face}>
        <Picture row={row} />
      </span>
      <span className={s.who}>
        <Name row={row} className={cn(s.name, "rounded", FOCUS_CARD)} />
        <small>
          {plural(row.wins, "victoire")}
          {behind > 0 && <span className={s.large}>, {plural(behind, "trophée")} avant le premier</span>}
        </small>
      </span>
      <Move move={row.move} />
      <Trophies value={row.trophies} white={row.me} className={s.trophies} />
    </>
  );
}

/** First, second and third in this order; the styles put the first in the middle. */
export function Podium({ rows }: { rows: Row[] }) {
  return (
    <ol className={s.podium} aria-label="Les trois premiers">
      {[0, 1, 2].map((index) => {
        const row = rows[index];
        return (
          <li key={index} className={cn(s.step, !row && s.free)}>
            <div className={s.player}>
              {row ? (
                <>
                  <img className={s.crown} src="/pieces/couronne.svg" alt="" />
                  <span className={s.medal}>
                    <Picture row={row} />
                  </span>
                  <Name row={row} className={cn(s.stepName, "rounded", FOCUS)} />
                  <Trophies value={row.trophies} className={s.stepTrophies} />
                </>
              ) : (
                <>
                  <span className={s.freeMedal} aria-hidden="true">
                    ?
                  </span>
                  <span className={s.stepName}>Place libre</span>
                </>
              )}
            </div>
            <div className={s.block}>
              <span aria-hidden="true">{index + 1}</span>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
