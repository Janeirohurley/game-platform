"use client";

import { useState } from "react";
import Link from "next/link";

import { plural } from "@/components/profile/profile-shared";
import { agoText, formatDate, isBanned } from "@/lib/admin/format";
import type { AdminMatch } from "@/lib/admin/queries";
import { disableReportedAction, dismissReportAction } from "@/lib/admin/report-actions";
import { REPORT_REASONS } from "@/lib/reports/reasons";
import type { ReportRow } from "@/lib/reports/reports";
import { cn } from "cn";
import { MatchButton } from "./match-button";
import { BLOCK, BUTTON_MAUVE, BUTTON_PINK, gameLabel, HINT, LINES, ofName, Pill, Who } from "./ui";
import { BanWindow, ConfirmWindow } from "./user-row-actions";

const ACTION = "h-11 px-3.5 text-[14.5px] lg:h-10";

/** `matches`: the finished ones, by table. */
export function ReportsList({ rows, matches }: { rows: ReportRow[]; matches: AdminMatch[] }) {
  return (
    <ul aria-label="Signalements" className={cn(BLOCK, LINES, "px-3.5 lg:px-5")}>
      {rows.map((row) => (
        <Report key={row.id} row={row} match={matches.find(({ roomId }) => roomId === row.roomId)} />
      ))}
    </ul>
  );
}

function Report({ row, match }: { row: ReportRow; match?: AdminMatch }) {
  const [asking, setAsking] = useState<"disable" | "dismiss" | null>(null);
  const close = () => setAsking(null);
  const { reported } = row;
  const open = row.status === "open";
  const banned = isBanned(reported);

  return (
    <li className="py-4">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <Who image={reported.image} name={reported.name}>
          Signalé par {plural(row.people, "personne")}
        </Who>
        <span className="flex flex-wrap gap-2">
          {banned && <Pill tone="red">Désactivé</Pill>}
          <Pill tone={open ? "yellow" : "grey"}>
            {open ? "À regarder" : row.decision === "disabled" ? "Compte désactivé" : "Classé sans suite"}
          </Pill>
        </span>
      </div>
      <p className="mt-2.5 text-base font-bold">{REPORT_REASONS[row.reason]}</p>
      {row.text && <p className="mt-0.5 text-[15.5px] leading-[22px] whitespace-pre-wrap wrap-anywhere">{row.text}</p>}
      <p className={cn(HINT, "mt-1 wrap-anywhere")}>
        Par {row.reporterName}, {agoText(row.createdAt)}
        {row.gameId && `, à une table de ${gameLabel(row.gameId)}`}
        {row.decidedAt && (
          <span className="block">
            Fermé le {formatDate(row.decidedAt)}
            {row.decidedBy && ` par ${row.decidedBy}`}
          </span>
        )}
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        {reported.gamerTag && (
          <Link href={`/admin/gamers/${encodeURIComponent(reported.gamerTag)}`} className={cn(BUTTON_MAUVE, ACTION)}>
            Voir la fiche
          </Link>
        )}
        {row.paidMatchId ? (
          <Link href={`/admin/matches/payantes/${row.paidMatchId}`} className={cn(BUTTON_MAUVE, ACTION)}>
            Voir la partie
          </Link>
        ) : (
          match && (
            <MatchButton match={match} className={cn(BUTTON_MAUVE, ACTION)}>
              Voir la partie
            </MatchButton>
          )
        )}
        {open && (
          <>
            <button type="button" onClick={() => setAsking("dismiss")} className={cn(BUTTON_MAUVE, ACTION)}>
              Classer sans suite
            </button>
            {!banned && !reported.deletedAt && (
              <button type="button" onClick={() => setAsking("disable")} className={cn(BUTTON_PINK, ACTION)}>
                Désactiver le compte
              </button>
            )}
          </>
        )}
      </div>
      {asking === "disable" && (
        <BanWindow account={reported} action={(input) => disableReportedAction(row.id, input)} onClose={close} />
      )}
      {asking === "dismiss" && (
        <ConfirmWindow
          title={"Classer sans suite\u00a0?"}
          text={`Le signalement contre ${reported.name} se ferme. Rien ne change pour le compte ${ofName(reported.name)}.`}
          button="Classer"
          action={() => dismissReportAction(row.id)}
          onClose={close}
        />
      )}
    </li>
  );
}
