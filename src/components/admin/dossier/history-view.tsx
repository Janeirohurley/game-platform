import type { ReactNode } from "react";
import Link from "next/link";

import { signedPoints } from "@/components/wallet/wallet-shared";
import { several, LOOK } from "@/lib/admin/dossier";
import { LIFE_FILTERS, listLife, type LifeItem } from "@/lib/admin/dossier-queries";
import { dayKey, formatDay, formatTime } from "@/lib/admin/format";
import { journalLine } from "@/lib/admin/journal";
import { hrefWith } from "@/lib/admin/url-params";
import { cn } from "cn";
import type { AdminIconName } from "../icons";
import { gameLabel } from "../ui";
import s from "./dossier.module.css";
import { Dot, RESULTS } from "./parts";
import { More } from "./points-view";
import type { View } from "./view";
import { OpenButton } from "./windows-context";

const GREEN = "#12a35a";
const YELLOW = "#c98a05";
const VIOLET = "#5b3fd0";
const GREY = "#6b6380";

interface Line {
  icon: AdminIconName;
  color: string;
  title: string;
  sub: string;
  /** Its window. */
  open?: ["mv" | "match", string];
}

type AdminRow = Extract<LifeItem, { kind: "admin" }>["row"];

/** On the file of the account, the journal talks about « lui ». */
function adminTitle({ action, details }: AdminRow): string | null {
  const days = Number(details.days) || 0;
  switch (action) {
    case "account.freeze":
      return "a bloqué ses points";
    case "account.unfreeze":
      return "a débloqué ses points";
    case "revoke_sessions":
      return "l’a déconnecté partout";
    case "ban":
      return `a désactivé le compte${days ? ` pour ${several(days, "jour")}` : " sans date de fin"}`;
    case "unban":
      return "a réactivé le compte";
    case "set_role":
      return details.role === "admin" ? "l’a nommé admin" : "lui a retiré le rôle admin";
    case "account.delete":
      return "a préparé l’effacement";
    case "account.keep":
      return "a annulé l’effacement";
    case "account.exclude":
      return "a exclu le compte";
    case "account.lift":
      return "a levé l’exclusion";
    case "account.erase":
      return "a effacé le compte";
    case "account.note":
      return "a écrit une note";
    default:
      return null;
  }
}

function lineOf(item: LifeItem): Line {
  switch (item.kind) {
    case "movement": {
      const { id, cat, title, delta, why, by, failed } = item.movement;
      return {
        ...LOOK[cat],
        title: failed ? `${title}, ${failed.toLowerCase()}` : `${title}, ${signedPoints(delta)}`,
        sub: [why, by && `Par ${by}`].filter(Boolean).join(". "),
        open: failed ? undefined : ["mv", id],
      };
    }
    case "accepted":
      return { icon: "done", color: YELLOW, title: "Retrait accepté", sub: `Par ${item.by ?? "un admin"}` };
    case "paid":
      return { icon: "withdrawals", color: GREEN, title: `Retrait payé, ${item.money}`, sub: `Par ${item.by ?? "un admin"}` };
    case "match": {
      const { gameId, outcome, net, against, stake } = item.match;
      const lost = outcome === "loss" || outcome === "left";
      return {
        icon: outcome === "win" ? "up" : lost ? "down" : "matches",
        color: outcome === "win" ? GREEN : lost ? "#d9630f" : GREY,
        title: `${gameLabel(gameId)}, ${RESULTS[outcome][1].toLowerCase()}${net === null ? "" : `, ${signedPoints(net)}`}`,
        sub: `Contre ${against}`,
        open: stake ? ["match", stake.id] : undefined,
      };
    }
    case "reported":
      return {
        icon: "warning",
        color: YELLOW,
        title: `Signalé par ${item.by} : ${item.reason.toLowerCase()}`,
        sub: [item.text, item.closedAt && `Traité le ${formatDay(item.closedAt)}.`].filter(Boolean).join(" "),
      };
    case "reports":
      return { icon: "warning", color: GREY, title: `A signalé ${item.who}`, sub: item.reason };
    case "connection":
      return {
        icon: "phone",
        color: item.result === "in" ? VIOLET : "#e23a2b",
        title: { in: "Nouvelle connexion", refused: "Connexion refusée", signup: "Inscription refusée" }[item.result],
        sub: `${item.device}, ${item.place}`,
      };
    case "admin": {
      const { row } = item;
      const { sentence, detail, icon, color, failed } = journalLine(row);
      const title = failed ? null : adminTitle(row);
      if (!title) return { icon, color, title: sentence, sub: detail };
      return { icon, color: "#a92318", title: `${row.actorName ?? row.actorEmail} ${title}`, sub: row.action === "account.delete" ? "À la demande du joueur" : detail };
    }
    case "event":
      return item.event === "confirmed"
        ? { icon: "done", color: GREEN, title: "Adresse mail confirmée", sub: "" }
        : item.event === "leave"
          ? { icon: "clock", color: YELLOW, title: "A demandé l’effacement", sub: "Depuis son profil" }
          : { icon: "back", color: GREEN, title: "Est revenu, le compte est gardé", sub: "" };
    case "created":
      return { icon: "player", color: VIOLET, title: "Compte créé", sub: item.inviter ? `Invité par ${item.inviter}` : "Sans invitation" };
    case "renamed":
      return { icon: "note", color: GREY, title: "A changé de pseudo", sub: `Avant : ${item.before}` };
    case "erased":
      return { icon: "erase", color: "#14102b", title: "Compte effacé", sub: "" };
  }
}

const dayTitle = (date: Date) =>
  new Intl.DateTimeFormat("fr-FR", {
    timeZone: "Africa/Bujumbura",
    weekday: "long",
    day: "numeric",
    month: "long",
    year: dayKey(date).slice(0, 4) === dayKey(new Date()).slice(0, 4) ? undefined : "numeric",
  }).format(date);

/** « Historique »: everything which happened to the account, day by day. */
export async function HistoryView({ view }: { view: View }) {
  const { user: me } = view.account;
  // A robot only plays.
  const filters = LIFE_FILTERS.filter(([key]) => !me.isBot || ["all", "par", "adm", "cpt"].includes(key));
  const filter = filters.find(([key]) => key === view.vie) ?? filters[0];
  const { items, total } = await listLife(view.account, filter[0], view.voir);

  return (
    <section className={s.block}>
      <h2>Toute la vie du compte</h2>
      <nav className={cn(s.chips, s.flat)} aria-label="Quoi">
        {filters.map(([key, label]) => (
          <Link key={key} href={view.link({ vie: key === "all" ? "" : key, voir: "" })} scroll={false} aria-current={key === filter[0] ? "true" : undefined}>
            {label}
          </Link>
        ))}
      </nav>
      {items.map((item, index) => {
        const { icon, color, title, sub, open } = lineOf(item);
        const inside: ReactNode = (
          <>
            <Dot icon={icon} color={color} />
            <span className={cn(s.m, "break-words")}>
              <b>{title}</b>
              {sub && <span>{sub}</span>}
            </span>
            <span className={cn(s.e, "flex-none!")}>
              <span>{formatTime(item.at)}</span>
            </span>
          </>
        );
        return (
          <div key={`${item.kind}:${item.key}`}>
            {(index === 0 || dayKey(items[index - 1].at) !== dayKey(item.at)) && <p className={s.day}>{dayTitle(item.at)}</p>}
            {open ? (
              <OpenButton name={open[0]} arg={open[1]} className={s.row}>
                {inside}
              </OpenButton>
            ) : (
              <div className={s.row}>{inside}</div>
            )}
          </div>
        );
      })}
      {items.length === 0 && <p className={s.empty}>Rien de ce type.</p>}
      <div className="flex flex-wrap gap-x-6">
        <More view={view} total={total} what="lignes" />
        <Link href={hrefWith("/admin/audit", { target: me.id })} className={s.link}>
          Ouvrir le journal
        </Link>
      </div>
    </section>
  );
}
