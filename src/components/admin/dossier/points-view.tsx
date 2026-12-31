import Link from "next/link";

import { count, signedPoints } from "@/components/wallet/wallet-shared";
import { CATS, checkOf, LINES_STEP, listOf, LOOK, several, type Cat, type DossierPeriod, type PeriodFigures } from "@/lib/admin/dossier";
import { getFigures, getTotals, listMovements, type Movement } from "@/lib/admin/dossier-queries";
import { formatDate } from "@/lib/admin/format";
import { cn } from "cn";
import { AdminIcon } from "../icons";
import s from "./dossier.module.css";
import { LiveForm } from "./live-form";
import { Amount, Dot } from "./parts";
import { PeriodChips, periodOf } from "./period-chips";
import type { View } from "./view";
import { OpenButton } from "./windows-context";

/** The balance read again: exact, or the gap in red. */
export function PointsCheck({ figures, period }: { figures: PeriodFigures; period: DossierPeriod }) {
  const { gap, text } = checkOf(figures, period);
  return (
    <p className={cn(s.ok, gap !== 0 && s.red)} role={gap ? "alert" : undefined}>
      <AdminIcon name={gap ? "warning" : "done"} className={s.ic} />
      <span>{text}</span>
    </p>
  );
}

/** « Voir les 12 mouvements d’avant », twenty at a time. */
export function More({ view, total, what }: { view: View; total: number; what: string }) {
  const left = total - view.voir;
  if (left <= 0) return null;
  return (
    <Link href={view.link({ voir: view.voir + LINES_STEP })} scroll={false} className={s.link}>
      {left > 1 ? `Voir les ${count(left)} ${what}` : `Voir 1 ${what.slice(0, -1)}`} d’avant
    </Link>
  );
}

/** « Points »: every movement, with the balance after it. */
export async function PointsView({ view }: { view: View }) {
  const { account, type, q, voir } = view;
  const wallet = account.wallet?.id;
  const period = periodOf(view);
  const cats = CATS.filter(([cat]) => cat === type).map(([cat]) => cat);
  const [figures, totals, list] = await Promise.all([
    getFigures(wallet, period),
    getTotals(wallet),
    listMovements(account.user.id, wallet, { period, cats: cats.length ? cats : undefined, search: q, limit: voir }),
  ]);
  const { rows, total, failed, added, taken } = list;
  const boxes: [string, string][] = [
    ["Entrés", count(added)],
    ["Sortis", count(taken)],
    ["Différence", signedPoints(added - taken)],
    ["Mouvements", count(total)],
  ];

  return (
    <>
      <PeriodChips view={view} />
      <section className={s.block}>
        <div className="flex items-center gap-2.5">
          <h2 className={cn(s.h2, "flex-1")}>Tous ses mouvements</h2>
          <OpenButton name="export" className={s.btn}>
            <AdminIcon name="download" />
            Exporter
          </OpenButton>
        </div>
        {figures.count > 0 && <PointsCheck figures={figures} period={period} />}
        <LiveForm key={`${type}:${view.per}`} path={view.path} params={{ ...view.params, voir: "" }} className={s.dates} role="search">
          <input className={cn(s.f, s.q)} type="search" name="q" placeholder="Joueur, motif ou référence" aria-label="Chercher" defaultValue={q} maxLength={120} />
          <select className={s.f} name="type" aria-label="Type" defaultValue={cats[0] ?? ""}>
            <option value="">Tous les types</option>
            {CATS.filter(([cat]) => totals[cat as Cat]).map(([cat, name]) => (
              <option key={cat} value={cat}>
                {name}
              </option>
            ))}
          </select>
        </LiveForm>
        <div className={s.sum}>
          {boxes.map(([label, value]) => (
            <div key={label}>
              <span>{label}</span>
              <b className={s.num}>{value}</b>
            </div>
          ))}
        </div>
        {rows.length ? (
          <>
            <div className={s.rows}>
              {rows.map((row) => (
                <MovementLine key={row.id} row={row} />
              ))}
            </div>
            <More view={view} total={total + failed} what="mouvements" />
          </>
        ) : (
          <p className={s.empty}>Aucun mouvement trouvé. Change les dates ou le type.</p>
        )}
        {failed > 0 && <p className={s.hint}>{several(failed, "mouvement")} en gris : pas passé, donc pas compté.</p>}
      </section>
    </>
  );
}

function MovementLine({ row }: { row: Movement }) {
  const { icon, color } = LOOK[row.cat];
  const inside = (
    <>
      <Dot icon={icon} color={row.failed ? "#8f86a6" : color} />
      <span className={s.m}>
        <b>{row.title}</b>
        {row.why && <span>{row.why}</span>}
        <span>{formatDate(row.at)}</span>
      </span>
      <span className={s.f2}>{row.who.length ? listOf(row.who) : row.other}</span>
      <span className={s.e}>
        {row.failed ? (
          <b>{row.failed}</b>
        ) : (
          <>
            <Amount value={row.delta} />
            <span className={s.num}>solde {count(row.after)}</span>
          </>
        )}
      </span>
    </>
  );
  return row.failed ? (
    <div className={cn(s.row, s.mv, s.dead)}>{inside}</div>
  ) : (
    <OpenButton name="mv" arg={row.id} className={cn(s.row, s.mv)}>
      {inside}
    </OpenButton>
  );
}
