import type { Metadata } from "next";

import { BotButtons, BotsList } from "@/components/admin/bots-admin";
import { Filters, SearchField, SelectField } from "@/components/admin/filters";
import { count, gameLabel, NoResult, PageHeader, Pager } from "@/components/admin/ui";
import { listBotsAdmin } from "@/lib/admin/bot-queries";
import { requireAdminSession } from "@/lib/admin/session";
import { hrefWith, readParams, type RawParams } from "@/lib/admin/url-params";
import { BOT_MODES, BOT_STATUSES } from "@/lib/db/schema/bots";
import { GAME_IDS } from "@/lib/games/registry";

export const metadata: Metadata = {
  title: "Robots — Administration",
};

const PAGE_SIZE = 20;
const PATH = "/admin/bots";

/** « le Ludo », « les Échecs » */
const theGame = (id: string) => {
  const name = gameLabel(id);
  return `${name.endsWith("s") && id !== "tetris" ? "les" : "le"} ${name}`;
};

/** Changes go through the audited actions; this page only reads. */
export default async function AdminBotsPage({ searchParams }: { searchParams: RawParams }) {
  await requireAdminSession();
  const { page, text, oneOf } = await readParams(searchParams);
  const search = text("q");
  const game = oneOf("game", GAME_IDS);
  const mode = oneOf("mode", BOT_MODES);
  const status = oneOf("status", BOT_STATUSES);

  const list = await listBotsAdmin({ page, pageSize: PAGE_SIZE, search, gameId: game, mode, status });
  const filters = { q: search, game, mode, status };

  const ready = GAME_IDS.filter((id) => list.availableByGame[id]);
  const none = GAME_IDS.length - ready.length;

  return (
    <>
      <PageHeader
        title="Robots"
        subtitle="Ils complètent les tables, ou jouent à la place d’un compte."
        phoneSubtitle="Ils complètent les tables"
      />

      <div className="mb-3 flex flex-col-reverse gap-2.5 lg:mb-4 xl:flex-row xl:items-center xl:gap-4">
        <Filters action={PATH} className="grid flex-1 grid-cols-2 gap-2 lg:grid-cols-[minmax(0,3fr)_repeat(3,minmax(0,2fr))] lg:gap-3">
          <SearchField value={search} placeholder="Nom ou compte" className="max-lg:col-span-2" />
          <SelectField
            name="game"
            label="Jeu"
            value={game ?? ""}
            options={[{ value: "", label: "Tous les jeux" }, ...GAME_IDS.map((id) => ({ value: id, label: gameLabel(id) }))]}
          />
          <SelectField
            name="status"
            label="État"
            value={status ?? ""}
            options={[
              { value: "", label: "Tous les états" },
              { value: "idle", label: "Disponible" },
              { value: "in_match", label: "En partie" },
              { value: "disabled", label: "Éteint" },
            ]}
          />
          <SelectField
            name="mode"
            label="Rôle"
            value={mode ?? ""}
            className="max-lg:col-span-2"
            options={[
              { value: "", label: "Tous les rôles" },
              { value: "pool", label: "En réserve" },
              { value: "attached", label: "Joue pour un compte" },
            ]}
          />
        </Filters>
        <BotButtons games={[...GAME_IDS]} />
      </div>

      <p className="mb-3 rounded-[14px] bg-[#f1edfb] px-4 py-3.5 text-[14.5px] leading-5 font-semibold lg:mb-4 lg:px-5 lg:text-[15px]">
        {ready.length === 0
          ? "Aucun robot disponible tout de suite. Remplis la réserve pour compléter les tables."
          : `Disponibles tout de suite : ${ready.map((id) => `${count(list.availableByGame[id])} pour ${theGame(id)}`).join(", ")}.${
              none > 1 ? " Les autres jeux n’en ont pas." : none === 1 ? " L’autre jeu n’en a pas." : ""
            }`}
      </p>

      {list.rows.length === 0 ? (
        <NoResult filtered={Boolean(search || game || mode || status)} clearHref={PATH} icon="robot" title="Aucun robot" notFound="Aucun robot trouvé">
          Crée le premier avec « Nouveau robot ».
        </NoResult>
      ) : (
        <>
          <BotsList rows={list.rows} />
          <Pager page={page} pageSize={PAGE_SIZE} total={list.total} href={(to) => hrefWith(PATH, { ...filters, page: to })} />
        </>
      )}
    </>
  );
}
