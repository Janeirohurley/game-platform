import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { ConnectionsView } from "@/components/admin/dossier/connections-view";
import { Desk } from "@/components/admin/dossier/desk";
import s from "@/components/admin/dossier/dossier.module.css";
import { HistoryView } from "@/components/admin/dossier/history-view";
import { MatchesView } from "@/components/admin/dossier/matches-view";
import { Avatar, Badge } from "@/components/admin/dossier/parts";
import { PointsView } from "@/components/admin/dossier/points-view";
import { RelationsView } from "@/components/admin/dossier/relations-view";
import { RetryExclusion } from "@/components/admin/dossier/retry-exclusion";
import { SummaryView } from "@/components/admin/dossier/summary-view";
import { TabsBar } from "@/components/admin/dossier/tabs-bar";
import type { View } from "@/components/admin/dossier/view";
import { OpenButton } from "@/components/admin/dossier/windows-context";
import type { FileInfo } from "@/components/admin/dossier/window-parts";
import { count } from "@/components/wallet/wallet-shared";
import { daysLeft, deletionDay } from "@/lib/account/deletion";
import { LINES_STEP, PERIODS, several, TABS, type Tab } from "@/lib/admin/dossier";
import { getAccount, getSituation, payoutOf, type DossierAccount } from "@/lib/admin/dossier-queries";
import { formatDate, formatDay, isBanned } from "@/lib/admin/format";
import { requireAdminSession } from "@/lib/admin/session";
import { hrefWith, parsePositiveInt, readParams, type RawParams } from "@/lib/admin/url-params";
import { cn } from "cn";

type Props = { params: Promise<{ userId: string }>; searchParams: RawParams };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  await requireAdminSession();
  const account = await getAccount((await params).userId);
  return { title: `${account?.name ?? "Compte"} — Administration` };
}

const VIEWS: Record<Tab, (props: { view: View }) => Promise<React.ReactNode>> = {
  resume: SummaryView,
  points: PointsView,
  parties: MatchesView,
  relations: RelationsView,
  connexions: ConnectionsView,
  vie: HistoryView,
};
/** A robot has neither points nor connections. */
const ROBOT_TABS: Tab[] = ["parties", "vie"];

/** The whole file of an account: who it is, where its points come from, and what to do about it. */
export default async function AccountPage({ params, searchParams }: Props) {
  const session = await requireAdminSession();
  const account = await getAccount((await params).userId);
  if (!account) notFound();
  const { user: me, name, profile, agent } = account;
  const { text, oneOf } = await readParams(searchParams);
  const situation = await getSituation(account);
  const { live, waiting, sessions, lastMatch, settings, balance } = situation;

  const tabs = me.isBot ? TABS.filter(([key]) => ROBOT_TABS.includes(key)) : TABS;
  const tab = tabs.find(([key]) => key === text("onglet"))?.[0] ?? tabs[0][0];
  const path = `/admin/comptes/${me.id}`;
  const kept = Object.fromEntries(["onglet", "per", "du", "au", "type", "q", "parties", "vie", "voir"].map((key) => [key, text(key)]));
  const view: View = {
    account,
    situation,
    tab,
    per: oneOf("per", PERIODS) ?? "all",
    du: kept.du,
    au: kept.au,
    type: kept.type,
    q: kept.q,
    parties: kept.parties,
    vie: kept.vie,
    // shortcut: 2 000 lines on one page at most, add pages when an account really has more to read.
    voir: Math.min(2000, Math.max(LINES_STEP, parsePositiveInt(kept.voir, LINES_STEP))),
    path,
    params: kept,
    link: (changes) => hrefWith(path, { ...kept, ...changes }),
  };

  const erased = me.deletedAt !== null;
  const excluded = me.excludedAt !== null;
  const disabled = !excluded && isBanned(me);
  const file: FileInfo = {
    id: me.id,
    name,
    path,
    publicHref: profile?.isPublic ? `/profile/${encodeURIComponent(profile.username)}` : null,
    journalHref: hrefWith("/admin/audit", { target: me.id }),
    isMe: me.id === session.user.id,
    isBot: me.isBot,
    isAdmin: me.role === "admin",
    erased,
    excluded,
    disabled,
    leaving: me.deletionRequestedAt !== null,
    frozen: account.wallet?.status === "frozen",
    balance,
    devices: sessions,
    live,
    waiting: waiting.map((request) => ({
      id: request.id,
      points: request.amountMinor,
      money: payoutOf(request, settings),
      approved: request.status === "approved",
      at: request.createdAt,
    })),
  };
  const Shown = VIEWS[tab];
  // eslint-disable-next-line react-hooks/purity -- a server component runs once
  const age = Math.floor((Date.now() - me.createdAt.getTime()) / 86_400_000);

  return (
    <div className={s.page}>
      <Desk file={file}>
        <p className={s.crumb}>
          <Link href="/admin/gamers">Joueurs</Link> › {erased ? `dossier ${me.id.slice(0, 8)}` : me.isBot ? "Robot" : <Mail account={account} />}
        </p>
        <section className={cn(s.block, s.who)}>
          <Avatar image={me.image} gone={erased} robot={me.isBot} />
          <div>
            <h1>{name}</h1>
            <div className={s.pills}>
              <State file={file} banExpires={me.banExpires} />
              {!erased && profile && <Badge tone="mauve">Niveau {count(profile.level)}</Badge>}
              {file.frozen && !erased && <Badge tone="yellow">Points bloqués</Badge>}
              {live.length > 0 && <Badge tone="mauve">En partie</Badge>}
              {file.isAdmin && <Badge tone="dark">Admin</Badge>}
              {me.isBot && <Badge tone="mauve">Robot</Badge>}
              {agent && (agent.status === "active" || agent.status === "suspended") && !erased && (
                <Link href="/admin/agents">
                  <Badge tone="mauve">{`Agent ${agent.code}${agent.status === "suspended" ? ", suspendu" : ""}`}</Badge>
                </Link>
              )}
            </div>
            <p className={cn(s.sub, "mt-[7px]!")}>
              Inscrit le {formatDay(me.createdAt)}, {age > 0 ? `il y a ${several(age, "jour")}` : "aujourd’hui"}.
              {lastMatch && ` Dernière partie le ${formatDate(lastMatch)}.`}
            </p>
          </div>
          <div className={s.acts}>
            {erased ? (
              <OpenButton name="export" className={s.btn}>
                Exporter
              </OpenButton>
            ) : (
              <>
                {!me.isBot && (
                  <OpenButton name="points" className={s.btn} disabled={excluded || file.isMe}>
                    Points
                  </OpenButton>
                )}
                <OpenButton name="actions" className={cn(s.btn, s.y)}>
                  Agir sur le compte
                </OpenButton>
              </>
            )}
          </div>
        </section>

        <Banners account={account} file={file} />

        <TabsBar open={tab}>
          {tabs.map(([key, label]) => (
            <Link key={key} href={view.link({ onglet: key === tabs[0][0] ? "" : key, voir: "" })} scroll={false} aria-current={key === tab ? "page" : undefined}>
              {label}
            </Link>
          ))}
        </TabsBar>
        <Shown view={view} />
      </Desk>
    </div>
  );
}

/** The name of the account only when it says more than the username. */
const Mail = ({ account: { user: me, name } }: { account: DossierAccount }) =>
  me.name === name ? me.email : `${me.name}, ${me.email}`;

function State({ file, banExpires }: { file: FileInfo; banExpires: Date | null }) {
  if (file.erased) return <Badge tone="grey">Effacé</Badge>;
  if (file.excluded) return <Badge tone="dark">Exclu</Badge>;
  if (file.disabled) return <Badge tone="red">{banExpires ? `Désactivé jusqu’au ${formatDay(banExpires)}` : "Désactivé"}</Badge>;
  if (file.leaving) return <Badge tone="yellow">Veut partir</Badge>;
  return <Badge tone="green">Compte actif</Badge>;
}

/** What is true of the account now, and the way back. */
function Banners({ account: { user: me, wallet, exclusion }, file }: { account: DossierAccount; file: FileInfo }) {
  if (me.deletedAt) {
    return (
      <div className={cn(s.banner, s.grey)}>
        Compte effacé le {formatDate(me.deletedAt)}. Son nom, son adresse et ses connexions n’existent plus. Ses mouvements restent, pour que les
        comptes du site soient justes.
      </div>
    );
  }
  if (me.excludedAt) {
    const unfinished = exclusion && !(exclusion.seatDoneAt && exclusion.withdrawalDoneAt && exclusion.pointsDoneAt);
    return (
      <>
        <div className={cn(s.banner, s.red)}>
          Exclu le {formatDate(me.excludedAt)}. Il ne peut plus entrer ni se réinscrire avec cette adresse. Raison : {exclusion?.reason ?? me.banReason}
          <OpenButton name="erase" className={s.link}>
            Effacer définitivement
          </OpenButton>
        </div>
        {unfinished && (
          <div className={cn(s.banner, s.yellow)}>
            {!exclusion.seatDoneAt
              ? "Il n’est pas encore sorti de sa table : le serveur de jeu n’a pas répondu."
              : !exclusion.withdrawalDoneAt
                ? "Son retrait n’est pas encore refusé."
                : "Ses points n’ont pas encore bougé : ils restent bloqués."}{" "}
            Le site réessaie chaque minute.
            <RetryExclusion userId={me.id} className={s.link} />
          </div>
        )}
      </>
    );
  }
  const left = me.deletionRequestedAt ? daysLeft(me.deletionRequestedAt) : 0;
  return (
    <>
      {file.disabled && (
        <div className={cn(s.banner, s.red)}>
          {me.banExpires ? `Désactivé jusqu’au ${formatDate(me.banExpires)}` : "Désactivé sans date de fin"}.{me.banReason && ` Raison : ${me.banReason}`}
          <OpenButton name="enable" className={s.link}>
            Réactiver
          </OpenButton>
        </div>
      )}
      {me.deletionRequestedAt && (
        <div className={cn(s.banner, s.yellow)}>
          Compte à effacer le {formatDay(deletionDay(me.deletionRequestedAt))}, dans {several(left, "jour")}.{" "}
          {file.disabled ? "Se reconnecter ne l’annule pas, car il est désactivé." : "S’il se reconnecte avant, il garde son compte."}
          <OpenButton name="stay" className={s.link}>
            Annuler l’effacement
          </OpenButton>
        </div>
      )}
      {file.frozen && (
        <div className={cn(s.banner, s.yellow)}>
          Ses points sont bloqués : il ne peut ni payer une partie ni demander un retrait.{wallet?.frozenReason && ` Raison : ${wallet.frozenReason}`}
          {!file.isMe && (
            <OpenButton name="unfreeze" className={s.link}>
              Débloquer
            </OpenButton>
          )}
        </div>
      )}
    </>
  );
}
