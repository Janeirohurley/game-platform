import Link from "next/link";

import { count, signedPoints } from "@/components/wallet/wallet-shared";
import { briefOf, fallOf, several, type DossierPeriod, type PeriodFigures } from "@/lib/admin/dossier";
import { getCurve, getFigures, getRealMoney, getSignals, getTotals, listNotes, money } from "@/lib/admin/dossier-queries";
import { formatDate, formatDay } from "@/lib/admin/format";
import { cn } from "cn";
import { AdminIcon } from "../icons";
import { Curve } from "./curve";
import s from "./dossier.module.css";
import { IN, OUT } from "./parts";
import { PeriodChips, periodOf } from "./period-chips";
import { PointsCheck } from "./points-view";
import type { View } from "./view";
import { OpenButton } from "./windows-context";

const DAY_MS = 86_400_000;

/** « Résumé »: the balance explained, what to check, the real money, from zero to today. */
export async function SummaryView({ view }: { view: View }) {
  const { account, situation } = view;
  const { user: me, wallet, exclusion, name } = account;
  const { live, waiting, balance, settings } = situation;
  const period = periodOf(view);
  const [totals, figures, moves, real, signals, notes] = await Promise.all([
    getTotals(wallet?.id),
    getFigures(wallet?.id, period),
    getCurve(me.id, wallet?.id, period),
    getRealMoney(me.id, wallet?.id),
    getSignals(account),
    listNotes(me.id),
  ]);

  const frozen = wallet?.status === "frozen";
  const erased = me.deletedAt !== null;
  const inPlay = live.reduce((sum, { entry }) => sum + entry, 0);
  const asked = waiting.reduce((sum, { amountMinor }) => sum + amountMinor, 0);
  const spots = [
    { label: frozen ? "Solde bloqué" : "Solde libre", value: balance, color: frozen ? "#8f86a6" : IN },
    { label: "Dans une partie en cours", value: inPlay, color: "#1f7fe0" },
    { label: "Retrait en attente", value: asked, color: OUT },
  ].filter(({ value }, index) => value || !index);

  const owed = waiting.reduce((sum, request) => sum + (request.payoutMinor ?? request.amountMinor * settings.sellMinorPerPoint), 0);
  const zero = money(0, settings.currency);
  const lines: [string, string][] = [
    ["Payé au site", real.sold || (real.missing.sales ? "pas noté" : zero)],
    ["Versé par le site", real.sent || (real.missing.payouts ? "pas noté" : zero)],
    ["À verser si tout est retiré", money(owed + balance * settings.sellMinorPerPoint, settings.currency)],
  ];
  const hints = [
    real.sold && real.missing.sales > 0 && `${several(real.missing.sales, "vente")} sans prix noté.`,
    real.sent && real.missing.payouts > 0 && `${several(real.missing.payouts, "versement")} sans montant noté.`,
    real.agentIn && `Payé à un agent : ${real.agentIn}.`,
    real.agentOut && `Reçu d’un agent : ${real.agentOut}.`,
    frozen && balance > 0 && "Rien ne part tant que ses points sont bloqués.",
  ].filter((hint): hint is string => Boolean(hint));

  // From the first day shown to the last one, whatever moved.
  const start = +(period.from ?? moves[0]?.at ?? me.createdAt);
  const end = Math.max(start + DAY_MS, Math.min(+(period.before ?? new Date()), +new Date()));

  return (
    <>
      <div className={s.first}>
        <section className={s.block}>
          <h2>En bref</h2>
          <p className={s.brief}>{briefOf({ name: erased ? "Ce joueur" : name, totals, inPlay, waiting: asked, bought: real.bought })}</p>
          <p className={cn(s.big, "mt-3.5")}>
            {count(balance)} <small>points{frozen && !erased && " bloqués"}</small>
          </p>
          {spots.length > 1 && (
            <>
              <div className={s.split} aria-hidden>
                {spots.map(({ label, value, color }) => (
                  <i key={label} style={{ flex: value, background: color }} />
                ))}
              </div>
              <ul className={s.keys}>
                {spots.map(({ label, value, color }) => (
                  <li key={label}>
                    <i style={{ background: color }} />
                    {label}
                    <b className={s.num}>{count(value)}</b>
                  </li>
                ))}
                <li className={s.b}>
                  En tout<b className={s.num}>{count(balance + inPlay + asked)}</b>
                </li>
              </ul>
            </>
          )}
          {waiting.length > 0 && (
            <OpenButton name="wd" className={cn(s.btn, s.y, "mt-3 w-full")}>
              Traiter son retrait
            </OpenButton>
          )}
        </section>

        {signals.length > 0 ? (
          <section className={s.block}>
            <h2>{exclusion || erased ? "Ce que montre son dossier" : signals.some(({ warn }) => warn) ? "À vérifier" : "À savoir"}</h2>
            <p className={s.sub}>Des faits, pas des accusations. C’est toi qui juges.</p>
            <ul className={s.sig}>
              {signals.map(({ warn, title, text, tab, vie }) => (
                <li key={title}>
                  <Link href={view.link({ onglet: tab, voir: "", ...(vie ? { vie } : {}) })} scroll={false}>
                    <span className={cn(s.d, !warn && s.i)}>
                      <AdminIcon name={warn ? "warning" : "info"} className={s.ic} />
                    </span>
                    <span>
                      <b>{title}</b>
                      <span className={s.tx}>{text}</span>
                    </span>
                    <AdminIcon name="next" className={s.ic} />
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ) : (
          <section className={s.block}>
            <h2>Rien à vérifier</h2>
            <p className={s.sub}>Pas de connexion partagée, pas de signalement, pas d’habitude étrange aux parties payantes.</p>
          </section>
        )}

        <section className={s.block}>
          <h2>L’argent réel</h2>
          <ul className={s.money}>
            {lines.map(([label, value]) => (
              <li key={label}>
                {label}
                <b className={s.num}>{value}</b>
              </li>
            ))}
          </ul>
          {hints.map((hint) => (
            <p key={hint} className={s.hint}>
              {hint}
            </p>
          ))}
        </section>
      </div>

      <PeriodChips view={view} />

      <div className={cn(s.grid2, s.even)}>
        <section className={s.block}>
          <h2>{figures.open ? `De ${count(figures.open)} à ${count(figures.close)}` : `De zéro à ${count(figures.close)}`}</h2>
          <p className={s.sub}>Touche une ligne pour voir ses mouvements.</p>
          {figures.count ? (
            <>
              <Fall view={view} figures={figures} period={period} />
              <PointsCheck figures={figures} period={period} />
            </>
          ) : (
            <p className={s.empty}>Aucun mouvement sur ces dates.</p>
          )}
        </section>
        <section className={cn(s.block, s.col)}>
          <h2>Son solde, jour après jour</h2>
          <p className={s.sub}>Touche la courbe pour savoir pourquoi elle bouge.</p>
          <Curve
            rows={moves.map(({ at, after, delta, title, why }) => ({ at: +at, after, move: signedPoints(delta), title, why }))}
            open={figures.open}
            close={figures.close}
            from={start}
            to={end}
          />
        </section>
      </div>

      <section className={s.block}>
        <h2>Notes des admins</h2>
        {notes.length ? (
          <ul className={s.rows}>
            {notes.map(({ id, text, at, by }) => (
              <li key={id} className={s.row}>
                <span className={cn(s.m, "break-words whitespace-pre-line")}>
                  {text}
                  <span>
                    {by ?? "Un admin"}, {formatDate(at)}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className={s.sub}>Aucune note. Le joueur ne les voit jamais.</p>
        )}
        <OpenButton name="note" className={s.link}>
          Écrire une note
        </OpenButton>
      </section>
    </>
  );
}

/** From the balance before to the balance after, one bar for each kind of movement. */
function Fall({ view, figures, period }: { view: View; figures: PeriodFigures; period: DossierPeriod }) {
  const { steps, at, size } = fallOf(figures);
  const base = { left: `${at(0)}%`, background: "#14102b" };
  const last = period.before && new Date(+period.before - DAY_MS);
  return (
    <div className={s.fall}>
      <div className={s.r}>
        <span>{period.from ? `Solde le ${formatDay(period.from)}` : "Départ"}</span>
        <span className={s.t}>{figures.open > 0 && <i style={{ ...base, width: `${size(figures.open)}%` }} />}</span>
        <span className={cn(s.v, s.num)}>{count(figures.open)}</span>
      </div>
      {steps.map(({ cat, name, count: times, sum, start, end }) => (
        <Link key={cat} href={view.link({ onglet: "points", type: cat, q: "", voir: "" })} scroll={false} title={`Voir ${several(times, "mouvement")}`}>
          <span>{name}</span>
          <span className={s.t}>
            <u style={{ left: `${at(start)}%` }} />
            <i style={{ left: `${at(Math.min(start, end))}%`, width: `${size(sum)}%`, background: sum > 0 ? IN : OUT }} />
          </span>
          <span className={cn(s.v, s.num, sum > 0 && s.plus)}>{signedPoints(sum)}</span>
        </Link>
      ))}
      <div className={cn(s.r, s.end)}>
        <span>{last ? `Solde le ${formatDay(last)}` : "Solde"}</span>
        <span className={s.t}>
          <u style={{ left: `${at(figures.close)}%` }} />
          <i style={{ ...base, width: `${size(figures.close)}%` }} />
        </span>
        <span className={cn(s.v, s.num)}>{count(figures.close)}</span>
      </div>
    </div>
  );
}
