import type { Metadata } from "next";

import { ReportsList } from "@/components/admin/reports-list";
import { Chips, EmptyBlock, PageHeader, Pager } from "@/components/admin/ui";
import { readMatches } from "@/lib/admin/queries";
import { requireAdminSession } from "@/lib/admin/session";
import { hrefWith, readParams, type RawParams } from "@/lib/admin/url-params";
import { listReports } from "@/lib/reports/reports";

export const metadata: Metadata = {
  title: "Signalements — Administration",
};

const PAGE_SIZE = 20;
const PATH = "/admin/signalements";

/** What players say of each other: an admin decides, nothing is automatic. */
export default async function AdminReportsPage({ searchParams }: { searchParams: RawParams }) {
  const session = await requireAdminSession();
  const { page, oneOf } = await readParams(searchParams);
  const status = oneOf("status", ["open", "closed"]);

  const { rows, counts, total } = await listReports({ viewerId: session.user.id, status, page, pageSize: PAGE_SIZE });
  const matches = await readMatches([...new Set(rows.flatMap(({ roomId }) => roomId ?? []))]);

  return (
    <>
      <PageHeader
        title="Signalements"
        subtitle="Des joueurs signalent un autre joueur. Il ne le sait pas, et rien n’est automatique : tu décides."
        phoneSubtitle={counts.open ? `${counts.open} à regarder` : "Rien à regarder"}
      />
      <Chips
        label="État des signalements"
        chips={[
          { label: "Tous", href: PATH, count: counts.open + counts.closed, open: !status },
          { label: "À regarder", href: hrefWith(PATH, { status: "open" }), count: counts.open, open: status === "open" },
          { label: "Fermés", href: hrefWith(PATH, { status: "closed" }), count: counts.closed, open: status === "closed" },
        ]}
      />
      <div className="mt-3">
        {rows.length === 0 ? (
          <EmptyBlock icon="warning" color="#12a35a" title={status === "open" ? "Rien à regarder" : "Aucun signalement"}>
            Les signalements des joueurs arrivent ici.
          </EmptyBlock>
        ) : (
          <ReportsList rows={rows} matches={matches} />
        )}
        <Pager page={page} pageSize={PAGE_SIZE} total={total} href={(to) => hrefWith(PATH, { status, page: to })} />
      </div>
    </>
  );
}
