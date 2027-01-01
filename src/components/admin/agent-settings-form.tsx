"use client";

import { useState } from "react";

import { Switch } from "@/components/ui/switch";
import { wide } from "@/components/wallet/wallet-shared";
import { saveAgentSettingsAction } from "@/lib/admin/agent-actions";
import { DAYS, marginBps } from "@/lib/agents/rules";
import type { AgentSettings } from "@/lib/agents/settings";
import { rakeText } from "@/lib/games/paid";
import { formatMoney, parseMajorToMinor } from "@/lib/wallet/money";
import { cn } from "cn";
import { useAdminAction } from "./modal";
import { BLOCK, BUTTON_LILITA, FIELD, HINT, LABEL, TITLE } from "./ui";

const CARD = cn(BLOCK, "px-4 pt-3.5 pb-4 lg:px-6 lg:pt-[17px] lg:pb-6");

/** « 2,5 » is 250, and 0 is a choice. Empty: null. Not a part: NaN. */
function readPart(text: string): number | null {
  const number = text.replace(/\s/g, "").replace(",", ".");
  if (!number) return null;
  return /^\d{1,2}(\.\d{1,2})?$/.test(number) ? Math.round(Number(number) * 100) : NaN;
}

function readLimit(text: string, currency: string): number | null {
  if (!text.trim()) return null;
  try {
    const minor = parseMajorToMinor(text, currency);
    return minor > 0 ? minor : NaN;
  } catch {
    return NaN;
  }
}

/** Nothing is chosen in advance; the server checks again. */
export function AgentSettingsForm({
  initial,
  prices,
  lastChange,
}: {
  initial: AgentSettings;
  prices: { currency: string; buyMinorPerPoint: number | null; sellMinorPerPoint: number };
  lastChange: string | null;
}) {
  const { currency } = prices;
  const part = (bps: number | null) => (bps === null ? "" : rakeText(bps));
  const [open, setOpen] = useState(initial.open);
  const [depositText, setDepositText] = useState(part(initial.depositBps));
  const [withdrawalText, setWithdrawalText] = useState(part(initial.withdrawalBps));
  const [payday, setPayday] = useState(initial.payday ? String(initial.payday) : "");
  const [limitText, setLimitText] = useState(
    initial.dailyLimitMinor === null ? "" : wide(formatMoney(initial.dailyLimitMinor, currency)).replace(/[^\d,\s]/g, "").trim(),
  );
  const [office, setOffice] = useState(initial.office);
  const [conditions, setConditions] = useState(initial.conditions);
  const { pending, run } = useAdminAction();

  const depositBps = readPart(depositText);
  const withdrawalBps = readPart(withdrawalText);
  const dailyLimitMinor = readLimit(limitText, currency);
  const valid = ![depositBps, withdrawalBps, dailyLimitMinor].some(Number.isNaN);
  const missing =
    [depositBps, withdrawalBps, dailyLimitMinor].filter((value) => value === null).length +
    [payday, office.trim(), conditions.trim()].filter((value) => !value).length;
  const priced = prices.buyMinorPerPoint !== null && prices.sellMinorPerPoint <= prices.buyMinorPerPoint;
  const ready = valid && missing === 0 && priced;

  const kept = marginBps(prices);
  const given = (depositBps || 0) + (withdrawalBps || 0);
  const loses = priced && given > kept;

  const field = (id: string, label: string, unit: string, text: string, change: (text: string) => void, wrong: string | null) => (
    <div className="min-w-0">
      <label htmlFor={id} className={LABEL}>
        {label}
      </label>
      <div className="relative mt-2">
        <input
          id={id}
          inputMode="decimal"
          autoComplete="off"
          placeholder="Pas encore choisi"
          value={text}
          onChange={(event) => change(event.target.value)}
          aria-invalid={wrong !== null}
          aria-describedby={`${id}-unit ${id}-hint`}
          className={cn(FIELD, "h-12 pr-14")}
        />
        <span id={`${id}-unit`} className="pointer-events-none absolute inset-y-0 right-4 flex items-center text-[15px] font-semibold text-[#6b6380]">
          {unit}
        </span>
      </div>
      <p id={`${id}-hint`} aria-live="polite" className={cn(HINT, "font-semibold text-[#a92318]", wrong && "mt-1.5")}>
        {wrong}
      </p>
    </div>
  );
  const wrongPart = (bps: number | null) => (Number.isNaN(bps) ? "Entre 0 et 99,99." : null);

  return (
    <form
      className="max-w-[860px]"
      onSubmit={(event) => {
        event.preventDefault();
        if (!valid) return;
        void run(() =>
          saveAgentSettingsAction({
            open: open && ready, depositBps, withdrawalBps, payday: payday ? Number(payday) : null, dailyLimitMinor, office, conditions,
          }),
        );
      }}
    >
      <div className="grid gap-3 lg:gap-4">
        <section className={cn(CARD, "flex items-center justify-between gap-4")}>
          <div className="min-w-0">
            <h2 className={TITLE}>{open && ready ? "Agents ouverts" : "Agents fermés"}</h2>
            <p id="agents-open-text" aria-live="polite" className={HINT}>
              {!valid
                ? "Corrige les cases en rouge d’abord."
                : missing > 0
                  ? `Remplis encore ${missing} case${missing > 1 ? "s" : ""} pour pouvoir ouvrir.`
                  : !priced
                    ? "Dans Tarifs, choisis un prix d’achat au moins égal au prix de retrait."
                    : open !== initial.open
                      ? `Appuie sur « Enregistrer » pour ${open ? "ouvrir" : "fermer"}.`
                      : open
                        ? "Les joueurs peuvent choisir un agent."
                        : "Tu peux ouvrir quand tu veux."}
            </p>
          </div>
          <Switch
            aria-label="Ouvrir les agents"
            aria-describedby="agents-open-text"
            checked={open && ready}
            disabled={!ready}
            onCheckedChange={setOpen}
            className="ml-7 origin-right scale-[1.625] data-unchecked:bg-[#c9bfe0] data-checked:bg-[#12a35a] data-disabled:opacity-100 lg:scale-[1.875]"
          />
        </section>

        <section className={CARD}>
          <h2 className={TITLE}>Commissions</h2>
          <div className="mt-2.5 grid gap-3 sm:grid-cols-2 lg:gap-4">
            {field("agents-deposit", "Sur un dépôt", "%", depositText, setDepositText, wrongPart(depositBps))}
            {field("agents-withdrawal", "Sur un retrait", "%", withdrawalText, setWithdrawalText, wrongPart(withdrawalBps))}
            <div>
              <label htmlFor="agents-payday" className={LABEL}>
                Jour de paiement
              </label>
              <select id="agents-payday" value={payday} onChange={(event) => setPayday(event.target.value)} className={cn(FIELD, "mt-2 h-12 cursor-pointer")}>
                <option value="">Choisir un jour</option>
                {DAYS.map((day, index) => (
                  <option key={day} value={index + 1}>
                    {day}
                  </option>
                ))}
              </select>
            </div>
            {field("agents-limit", "Limite par agent et par jour", currency, limitText, setLimitText, Number.isNaN(dailyLimitMinor) ? "Un montant plus grand que 0." : null)}
          </div>
          {priced && (
            <p role="status" className={cn("mt-3 rounded-xl px-3.5 py-2.5 text-[15px] leading-5 font-semibold", loses ? "bg-[#fde8e5] text-[#a92318]" : "bg-[#fff0bf] text-[#6e4a00]")}>
              Aujourd’hui, achat {wide(formatMoney(prices.buyMinorPerPoint!, currency))} et retrait {wide(formatMoney(prices.sellMinorPerPoint, currency))} : le site garde{" "}
              {rakeText(kept)} points sur 100.{" "}
              {loses ? `Tes deux commissions en donnent ${rakeText(given)} : le site perd des points.` : `Tes deux commissions en donnent ${rakeText(given)}.`}
            </p>
          )}
        </section>

        <section className={CARD}>
          <h2 className={TITLE}>Le bureau et les conditions</h2>
          <label htmlFor="agents-office" className={cn(LABEL, "mt-2.5")}>
            Adresse et heures
          </label>
          <textarea id="agents-office" rows={2} maxLength={500} value={office} placeholder="Écris où les agents viennent" onChange={(event) => setOffice(event.target.value)} className={cn(FIELD, "mt-2 block py-3")} />
          <label htmlFor="agents-conditions" className={cn(LABEL, "mt-4")}>
            Conditions des agents
          </label>
          <textarea id="agents-conditions" rows={8} maxLength={5000} value={conditions} placeholder="Écris le texte que chaque agent accepte" onChange={(event) => setConditions(event.target.value)} className={cn(FIELD, "mt-2 block py-3")} />
        </section>
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-3">
        <button type="submit" disabled={!valid || pending} className={cn(BUTTON_LILITA, "h-[50px] w-full lg:w-60")}>
          {pending ? "Un instant…" : "Enregistrer"}
        </button>
        {lastChange && <p className={cn(HINT, "max-lg:w-full max-lg:text-center")}>Dernier changement : {lastChange}</p>}
      </div>
    </form>
  );
}
