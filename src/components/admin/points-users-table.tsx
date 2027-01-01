"use client";

import { useState } from "react";

import type { UserBalanceRow } from "@/lib/admin/points-queries";
import { cn } from "cn";
import { PointsWindow } from "./adjust-points-dialog";
import { BUTTON_MAUVE, BUTTON_YELLOW, count, FOCUS, List, SMALL, Who } from "./ui";

/** The balances; on a phone the whole line opens the window. */
export function PointsUsersTable({ rows }: { rows: UserBalanceRow[] }) {
  const [open, setOpen] = useState<{ row: UserBalanceRow; start: "credit" | "debit" } | null>(null);
  const who = (row: UserBalanceRow) => (
    <Who image={row.image} robot={row.isBot} name={row.name}>
      {row.isBot ? "Robot" : row.email}
    </Who>
  );

  const balance = (row: UserBalanceRow) => (
    <span className="block text-right">
      <span className="block text-base leading-5 font-bold tabular-nums">{count(row.balanceMinor)}</span>
      <span className="block text-[13px] leading-[18px] text-[#6b6380]">points</span>
    </span>
  );

  return (
    <>
      <List
        label="Soldes des joueurs"
        rows={rows}
        rowKey={(row) => row.userId}
        rowClass="h-[66px]"
        columns={[
          { title: "Joueur", cell: who },
          { title: "Solde", className: "text-right", cell: balance },
          {
            title: "",
            className: "w-[330px]",
            cell: (row) => (
              <span className="flex justify-end gap-2">
                <button type="button" disabled={row.balanceMinor <= 0} onClick={() => setOpen({ row, start: "debit" })} className={cn(BUTTON_MAUVE, SMALL)}>
                  Retirer
                </button>
                {!row.isBot && (
                  <button type="button" onClick={() => setOpen({ row, start: "credit" })} className={cn(BUTTON_YELLOW, SMALL)}>
                    Ajouter des points
                  </button>
                )}
              </span>
            ),
          },
        ]}
        block={(row) => (
          <button
            type="button"
            onClick={() => setOpen({ row, start: row.isBot ? "debit" : "credit" })}
            aria-label={`Points de ${row.name} : ${row.balanceMinor}. ${row.isBot ? "Retirer" : "Ajouter ou retirer"}`}
            className={cn("flex min-h-[66px] w-full cursor-pointer items-center gap-3 rounded-lg py-2", FOCUS)}
          >
            <span className="min-w-0 flex-1">{who(row)}</span>
            {balance(row)}
          </button>
        )}
      />
      {open && (
        <PointsWindow
          target={open.row}
          start={open.start}
          onClose={() => setOpen(null)}
        />
      )}
    </>
  );
}
