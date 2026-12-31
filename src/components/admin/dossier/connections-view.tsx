import { count } from "@/components/wallet/wallet-shared";
import { getLinked, getRelations, listConnections, listDevices } from "@/lib/admin/dossier-queries";
import { getUserBalance } from "@/lib/admin/points-queries";
import { formatDate, formatDay, isBanned } from "@/lib/admin/format";
import { LEGAL } from "@/lib/legal";
import { cn } from "cn";
import s from "./dossier.module.css";
import { Avatar, Badge, Dot } from "./parts";
import { More } from "./points-view";
import type { View } from "./view";
import { OpenButton } from "./windows-context";

const RESULTS = { in: ["green", "Entré"], refused: ["red", "Refusé"], signup: ["red", "Inscription refusée"] } as const;

/** « Connexions »: open now, shared with whom, and the history. */
export async function ConnectionsView({ view }: { view: View }) {
  const { user: me } = view.account;
  const erased = me.deletedAt !== null;
  const [devices, linked, past, relations] = await Promise.all([
    listDevices(me.id),
    getLinked(me.id),
    listConnections(me.id, view.voir),
    getRelations(me.id),
  ]);
  const balances = new Map(await Promise.all(linked.map(async ({ id }) => [id, await getUserBalance(id)] as const)));
  const blocked = me.excludedAt !== null || isBanned(me);

  return (
    <>
      <section className={s.block}>
        <h2>Appareils ouverts maintenant</h2>
        {devices.length ? (
          <>
            <ul className={s.rows}>
              {devices.map(({ id, device, place, since, seen }) => (
                <li key={id} className={s.row}>
                  <Dot icon="phone" color="#5b3fd0" />
                  <span className={s.m}>
                    <b>{device}</b>
                    <span>
                      {place}, depuis le {formatDay(since)}
                    </span>
                  </span>
                  <span className={cn(s.e, s.w)}>
                    <span>vu le</span>
                    <b>{formatDate(seen)}</b>
                  </span>
                </li>
              ))}
            </ul>
            <OpenButton name="logout" className={cn(s.btn, "mt-2")}>
              Déconnecter partout
            </OpenButton>
          </>
        ) : (
          <p className={s.empty}>Aucun. {blocked ? "Bloquer un compte efface ses connexions ouvertes." : "Il n’est connecté nulle part."}</p>
        )}
      </section>

      {linked.length > 0 && (
        <section className={s.block}>
          <h2>Sur la même connexion</h2>
          <p className={s.sub}>Une même maison, un cybercafé ou un réseau de téléphone donnent aussi la même adresse.</p>
          <div className={s.rows}>
            {linked.map(({ id, name, image, createdAt }) => (
              <div key={id} className={s.row}>
                <Avatar image={image} />
                <span className={s.m}>
                  <b>{name}</b>
                  <span>
                    inscrit le {formatDate(createdAt)}
                    {relations.rows.some((row) => row.userId === id && row.invited) && ", invité par lui"}
                  </span>
                </span>
                <span className={s.e}>
                  <b className={s.num}>{count(balances.get(id) ?? 0)}</b>
                  <span>points</span>
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className={s.block}>
        <h2>Toutes ses connexions</h2>
        <p className={s.sub}>
          {me.excludedAt && !erased ? "Compte exclu : gardées jusqu’à ce qu’il soit effacé." : `Gardées ${LEGAL.connectionDays} jours.`}
        </p>
        <ul className={s.rows}>
          {past.rows.map(({ id, device, place, at, result }) => (
            <li key={id} className={s.row}>
              <span className={s.m}>
                <b>{device}</b>
                <span>
                  {place}, {formatDate(at)}
                </span>
              </span>
              <Badge tone={RESULTS[result][0]}>{RESULTS[result][1]}</Badge>
            </li>
          ))}
          {past.rows.length === 0 && <li className={s.empty}>{erased ? "Effacées avec le compte." : "Aucune pour le moment."}</li>}
        </ul>
        <More view={view} total={past.total} what="connexions" />
      </section>
    </>
  );
}
