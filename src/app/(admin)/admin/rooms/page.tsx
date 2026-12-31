import type { Metadata } from "next";
import Link from "next/link";
import { inArray } from "drizzle-orm";

import { seats, ServerDot, tableState } from "@/components/admin/live";
import { TableTalk } from "@/components/admin/rule-switches";
import { RefreshButton } from "@/components/admin/refresh-button";
import {
  BLOCK,
  BUTTON_MAUVE,
  EmptyBlock,
  FOCUS,
  GameIcon,
  gameLabel,
  List,
  NameLines,
  PageHeader,
  Pill,
  SMALL,
  Who,
} from "@/components/admin/ui";
import { plural } from "@/components/profile/profile-shared";
import { agoText } from "@/lib/admin/format";
import { getLiveKitOperationalStatus } from "@/lib/admin/livekit-status";
import { listActiveRealtimeRooms, type AdminRealtimeRoom } from "@/lib/admin/realtime-rooms";
import { requireAdminSession } from "@/lib/admin/session";
import { db } from "@/lib/db";
import { user } from "@/lib/db/schema/auth";
import { getGameById } from "@/lib/games/registry";
import { cn } from "cn";

export const metadata: Metadata = {
  title: "En direct — Administration",
};

const openedText = (room: AdminRealtimeRoom) => (room.createdAt ? agoText(new Date(room.createdAt)) : "—");
const tableName = (room: AdminRealtimeRoom) =>
  getGameById(room.gameId) ? gameLabel(room.gameId) : room.gameName || room.gameId;

/** Players and spectators both enter a table by this address. */
const watchHref = (room: AdminRealtimeRoom) => {
  const slug = getGameById(room.gameId)?.slug;
  return slug && `/games/${slug}/join/${encodeURIComponent(room.roomId)}`;
};

/** What happens now, asked to both servers at each visit. Nothing is stored. */
export default async function AdminLivePage() {
  await requireAdminSession();
  const [tables, voice] = await Promise.all([listActiveRealtimeRooms(), getLiveKitOperationalStatus()]);

  const rooms = tables.ok ? tables.rooms : [];
  const channels = voice.ok ? voice.rooms : [];
  const people = channels.flatMap((channel) => {
    const room = rooms.find(({ roomId }) => roomId === channel.gameRoomId);
    return channel.participants.map((person) => ({ ...person, channel, room }));
  });
  type Person = (typeof people)[number];
  const ids = people.flatMap(({ userId }) => userId ?? []);
  const images = new Map(
    ids.length
      ? (await db.select({ id: user.id, image: user.image }).from(user).where(inArray(user.id, ids))).map((row) => [row.id, row.image])
      : [],
  );

  const status = (name: string, ok: boolean, detail: string) => (
    <div className="flex items-center gap-3 lg:min-h-[81px] lg:gap-4 lg:rounded-[18px] lg:border-[1.5px] lg:border-[#e6e0f2] lg:bg-white lg:px-[23px] lg:py-3">
      <ServerDot ok={ok} className="lg:size-5" />
      <p className="min-w-0 flex-1 text-[15px] font-semibold lg:text-[17px] lg:font-bold">
        {name}
        <span className="lg:hidden"> : {ok ? "répond" : "ne répond pas"}</span>
        <span className="block text-[15px] font-medium text-[#6b6380] max-lg:hidden">{detail}</span>
      </p>
      <span className="max-lg:hidden">
        <Pill tone={ok ? "green" : "red"}>{ok ? "Répond" : "Ne répond pas"}</Pill>
      </span>
    </div>
  );
  const heading = "mt-4 mb-2.5 px-1 text-[17px] leading-6 font-bold lg:mt-[18px] lg:px-0 lg:text-[18px]";
  const talk = ({ roomId, gameId, siteOff, hostOff, adminOff, ...room }: AdminRealtimeRoom) => (
    <TableTalk table={{ roomId, gameId, siteOff, hostOff, adminOff, name: gameLabel(gameId) || room.gameName }} />
  );
  const spoken = (person: Person) =>
    person.room ? `${tableName(person.room)}, ouverte ${openedText(person.room)}` : person.channel.gameRoomId ? "Table fermée" : person.channel.name;
  const account = (person: Person) =>
    person.userId ? <Pill tone="green">Joueur</Pill> : <Pill tone="grey">Sans compte</Pill>;
  const face = (person: Person, detail?: string) => (
    <Who image={person.userId && images.get(person.userId)} name={person.name || "Sans nom"}>
      {detail}
    </Who>
  );

  return (
    <>
      <PageHeader
        title="En direct"
        subtitle="Ce qui se passe maintenant. La page se met à jour quand tu l’ouvres."
        phoneSubtitle="Ce qui se passe maintenant"
      >
        {tables.ok && <RefreshButton />}
      </PageHeader>

      <div className={cn(BLOCK, "grid gap-2 px-4 py-3.5 lg:grid-cols-2 lg:gap-4 lg:border-0 lg:bg-transparent lg:p-0")}>
        {status("Serveur de jeu", tables.ok, tables.ok ? `${plural(rooms.length, "table")} ouverte${rooms.length > 1 ? "s" : ""}` : "Aucune partie en ligne possible")}
        {status("Voix", voice.ok, voice.ok ? `${channels.length} ${channels.length > 1 ? "salons" : "salon"}, ${plural(people.length, "personne")}` : "Les joueurs ne s’entendent pas")}
      </div>

      <h2 className={heading}>
        <span className="lg:hidden">{rooms.length > 0 ? `${plural(rooms.length, "table")} ouverte${rooms.length > 1 ? "s" : ""}` : "Tables ouvertes"}</span>
        <span className="max-lg:hidden">Tables ouvertes</span>
      </h2>
      {!tables.ok ? (
        <EmptyBlock icon="live" color="#e23a2b" title="Le serveur de jeu ne répond pas" action={<RefreshButton />}>
          Les parties en ligne sont coupées. Relance-le, puis actualise.
        </EmptyBlock>
      ) : rooms.length === 0 ? (
        <EmptyBlock icon="games" title="Aucune table ouverte">
          Elles arrivent ici dès leur création.
        </EmptyBlock>
      ) : (
        <List
          label="Tables ouvertes"
          rows={rooms}
          rowKey={(room) => room.roomId}
          rowClass="h-[66px]"
          columns={[
            {
              title: "Jeu",
              className: "w-[23%]",
              cell: (room) => (
                <span className="flex items-center gap-2.5 font-bold">
                  <GameIcon game={room.gameId} />
                  {tableName(room)}
                </span>
              ),
            },
            { title: "Joueurs", className: "font-semibold tabular-nums", cell: seats },
            { title: "Spectateurs", className: "font-semibold tabular-nums", cell: (room) => room.spectators },
            {
              title: "État",
              cell: (room) => {
                const { label, tone } = tableState(room);
                return <Pill tone={tone}>{label}</Pill>;
              },
            },
            { title: "Ouverte", className: "text-[#6b6380]", cell: openedText },
            {
              title: "",
              className: "w-[270px]",
              cell: (room) => {
                const href = watchHref(room);
                return (
                  <span className="flex justify-end gap-2">
                    {talk(room)}
                    {href && (
                      <Link href={href} className={cn(BUTTON_MAUVE, SMALL)} aria-label={`Regarder la table de ${tableName(room)}`}>
                        Regarder
                      </Link>
                    )}
                  </span>
                );
              },
            },
          ]}
          block={(room) => {
            const { label, tone } = tableState(room);
            return (
              <>
              <Link href={watchHref(room) ?? "/games"} className={cn("flex min-h-[66px] items-center gap-3 rounded-lg py-2", FOCUS)}>
                <GameIcon game={room.gameId} />
                <NameLines name={`${tableName(room)}, ${seats(room)}`}>
                  {room.spectators > 0 && `${plural(room.spectators, "spectateur")}, `}
                  {openedText(room)}
                </NameLines>
                <Pill tone={tone}>{label}</Pill>
              </Link>
              <div className="pb-3 pl-[50px]">{talk(room)}</div>
              </>
            );
          }}
        />
      )}

      <h2 className={cn(heading, "lg:mt-[22px]")}>
        <span className="lg:hidden">{people.length > 0 ? `${plural(people.length, "personne")} parle${people.length > 1 ? "nt" : ""}` : "Qui parle"}</span>
        <span className="max-lg:hidden">Qui parle</span>
      </h2>
      {!voice.ok ? (
        <EmptyBlock icon="live" color="#e23a2b" title="La voix ne répond pas">
          Les parties continuent, mais les joueurs ne s’entendent pas. Relance-la, puis actualise.
        </EmptyBlock>
      ) : people.length === 0 ? (
        <EmptyBlock icon="users" title="Personne ne parle">
          Ceux qui ouvrent la voix à une table arrivent ici.
        </EmptyBlock>
      ) : (
        <List
          label="Qui parle"
          rows={people}
          rowKey={(person) => `${person.channel.name} ${person.identity}`}
          rowClass="h-[54px]"
          columns={[
            { title: "Personne", className: "w-1/3", cell: (person) => face(person) },
            { title: "Table", className: "w-1/3 font-medium", cell: spoken },
            { title: "Compte", cell: account },
          ]}
          block={(person) => (
            <span className="flex min-h-[66px] items-center justify-between gap-3 py-2">
              {face(person, person.room ? `Table de ${tableName(person.room)}` : spoken(person))}
              {account(person)}
            </span>
          )}
        />
      )}
    </>
  );
}
