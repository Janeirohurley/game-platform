import type { Metadata } from "next";
import Link from "next/link";

import { Filters, SearchField } from "@/components/admin/filters";
import { PointsUsersTable } from "@/components/admin/points-users-table";
import { count, Counter, LINK, NoResult, PageHeader, Pager } from "@/components/admin/ui";
import { plural } from "@/components/profile/profile-shared";
import { getPointsOverview, listUsersWithBalance } from "@/lib/admin/points-queries";
import { requireAdminSession } from "@/lib/admin/session";
import { hrefWith, readParams, type RawParams } from "@/lib/admin/url-params";
import { getWalletSettings } from "@/lib/wallet/settings";
import { cn } from "cn";

export const metadata: Metadata = {
  title: "Points — Administration",
};

const PAGE_SIZE = 20;
const PATH = "/admin/wallets";

/** The points held by each player, summed live from the ledger. */
export default async function AdminPointsPage({ searchParams }: { searchParams: RawParams }) {
  await requireAdminSession();
  const { page, text } = await readParams(searchParams);
  const search = text("q");

  const settings = await getWalletSettings();
  const overview = await getPointsOverview(settings);
  const { rows, total } = await listUsersWithBalance({ page, pageSize: PAGE_SIZE, search });
  const { handle } = overview.withdrawals;

  return (
    <>
      <PageHeader
        title="Points"
        subtitle="Le solde de chaque joueur, calculé à partir de tous ses mouvements."
        phoneSubtitle="Le solde de chaque joueur"
      />

      <div className="grid grid-cols-2 gap-2 lg:grid-cols-3 lg:gap-4">
        <Counter label="Points chez les joueurs" value={count(overview.points)}>
          dans {plural(overview.wallets, "solde")}
        </Counter>
        <Counter label="Mis de côté" value={count(handle.points)}>
          pour {plural(handle.count, "retrait")} à traiter
        </Counter>
        <Counter
          className="max-lg:col-span-2"
          label="Prix d’achat d’un point"
          value={
            settings.buyMinorPerPoint === null ? (
              <span className="font-sans text-[17px] font-bold text-[#a92318] lg:text-xl">Pas encore fixé</span>
            ) : (
              overview.prices.buy.replace("1 point = ", "")
            )
          }
        >
          <Link href="/admin/settings" className={cn(LINK, "text-sm")}>
            {settings.buyMinorPerPoint === null ? "Le fixer dans Tarifs" : "Le changer dans Tarifs"}
          </Link>
        </Counter>
      </div>

      <Filters action={PATH} className="my-3 lg:my-4 lg:max-w-[420px]">
        <SearchField value={search} placeholder="Nom, pseudo ou adresse mail" />
      </Filters>

      {rows.length === 0 ? (
        <NoResult
          filtered={search !== ""}
          clearHref={PATH}
          icon="points"
          title="Aucun joueur"
          notFound="Personne ne porte ce nom"
          advice="Essaie le pseudo ou l’adresse mail."
        >
          Ils arrivent ici dès leur inscription.
        </NoResult>
      ) : (
        <>
          <PointsUsersTable rows={rows} />
          <Pager
            page={page}
            pageSize={PAGE_SIZE}
            total={total}
            note=", sans les robots"
            href={(to) => hrefWith(PATH, { q: search, page: to })}
          />
          <p className="mt-4 text-center text-sm text-balance text-[#6b6380] lg:hidden">
            Appuie sur un joueur pour ajouter ou retirer des points
          </p>
        </>
      )}
    </>
  );
}
