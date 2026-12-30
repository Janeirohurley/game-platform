import type { ReactNode } from "react";
import Link from "next/link";

import { plural } from "@/components/profile/profile-shared";
import { daysLeft } from "@/lib/account/deletion";
import { formatDay } from "@/lib/admin/format";
import type { AdminUserRow } from "@/lib/admin/queries";
import { cn } from "cn";
import { BUTTON_MAUVE, List, Pill, points, SMALL } from "./ui";
import { UserRowActions, type Account } from "./user-row-actions";

/** The accounts whose player asked for the deletion, the first to go first. */
export function LeavingList({
  rows,
  who,
  account,
}: {
  rows: AdminUserRow[];
  who: (user: AdminUserRow) => ReactNode;
  account: (user: AdminUserRow) => Account;
}) {
  const left = (user: AdminUserRow) => {
    const days = daysLeft(user.deletionRequestedAt!);
    return <Pill tone={days <= 3 ? "red" : "yellow"}>{days === 0 ? "aujourd’hui" : plural(days, "jour")}</Pill>;
  };
  return (
    <List
      label="Comptes à supprimer"
      rows={rows}
      rowKey={(user) => user.id}
      columns={[
        { title: "Compte", className: "w-[34%]", cell: who },
        { title: "Demandé le", className: "text-[#6b6380]", cell: (user) => formatDay(user.deletionRequestedAt!) },
        { title: "Reste", cell: left },
        { title: "Points gardés", className: "font-semibold tabular-nums", cell: (user) => points(user.balanceMinor) },
        {
          title: "",
          className: "w-32",
          cell: (user) => (
            <span className="flex justify-end gap-2">
              {user.gamerTag && (
                <Link href={`/admin/gamers/${encodeURIComponent(user.gamerTag)}`} className={cn(BUTTON_MAUVE, SMALL)}>
                  Fiche
                </Link>
              )}
              <UserRowActions account={account(user)} />
            </span>
          ),
        },
      ]}
      block={(user) => (
        <UserRowActions account={account(user)}>
          <span className="min-w-0 flex-1 text-left">
            {who(user)}
            <span className="mt-1 block text-[13.5px] leading-5 text-[#6b6380]">
              Demandé le {formatDay(user.deletionRequestedAt!)}, {points(user.balanceMinor)}
            </span>
          </span>
          {left(user)}
        </UserRowActions>
      )}
    />
  );
}
