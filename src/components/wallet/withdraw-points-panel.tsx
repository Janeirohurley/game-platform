"use client";

import { useRef, useState, type ReactNode } from "react";
import { toast } from "sonner";

import { SecretCodeCard } from "@/components/account/secret-code";
import { BUTTON, BUTTON_YELLOW } from "@/components/arcade-styles";
import {
  walletApi,
  type WalletSettingsDto,
  type WithdrawalRequestDto,
} from "@/lib/wallet/api-client";
import { payoutText, pointPrices } from "@/lib/wallet/prices";
import { readMoney, type MoneyView } from "@/lib/wallet/rates";
import { newId } from "@/lib/new-id";
import { cn } from "cn";
import {
  CanWithdraw,
  CARD,
  CARD_TITLE,
  count,
  errorText,
  FIELD,
  formatDate,
  formatDay,
  LILITA,
  LINES,
  Pill,
  points,
  wide,
} from "./wallet-shared";

const STATES = {
  pending: { label: "En attente", tone: "wait" },
  approved: { label: "Approuvée", tone: "plain" },
  paid: { label: "Payée", tone: "good" },
  rejected: { label: "Refusée", tone: "bad" },
} as const;

const NOTE_MAX = 240;
const GREY = "text-[#6b6380]";
const LABEL = "block text-[15px] leading-5 font-bold lg:text-[17px]";

/** The line under the state: the reason of a refusal, the day of the payment… */
function noteOf({ status, adminNote, userNote, paidAt }: WithdrawalRequestDto) {
  if (status === "paid") return paidAt ? `Payée le ${formatDay(paidAt)}` : null;
  if (status === "approved") return "Paiement en cours";
  if (status === "pending") return userNote;
  return adminNote ? `${adminNote.replace(/[.\s]+$/, "")}, points rendus` : "Points rendus";
}

/** The points leave the wallet with the request, and come back if it is refused. */
export function WithdrawPointsPanel({
  settings,
  view,
  balance,
  gift,
  requests,
  ways,
  closed,
  onChanged,
}: {
  /** By an administrator: nothing new, the requests already sent stay. */
  closed: boolean;
  /** « Le système » or « Un agent », while the agents are open. */
  ways?: ReactNode;
  settings: WalletSettingsDto;
  view: MoneyView | null;
  /** What can leave: without the gifts. */
  balance: number;
  gift: number;
  requests: WithdrawalRequestDto[];
  onChanged: () => void;
}) {
  const [typed, setTyped] = useState("");
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [asking, setAsking] = useState(false);
  const [refusal, setRefusal] = useState<string | null>(null);
  /** The same key until the server answers: a second send is not a second request. */
  const idempotencyKey = useRef(newId());

  const { minWithdrawalPoints: minimum, sellMinorPerPoint, currency } = settings;
  const digits = typed.replace(/\s/g, "");
  const wanted = /^\d+$/.test(digits) ? Number(digits) : NaN;
  const worth = (amount: number) =>
    Number.isSafeInteger(sellMinorPerPoint * amount)
      ? wide(readMoney(sellMinorPerPoint * amount, currency, view))
      : "—";

  let problem: string | null = null;
  if (digits) {
    if (!Number.isSafeInteger(wanted)) problem = "Écris un nombre entier.";
    else if (wanted > balance) problem = gift > 0 ? `Tu peux retirer ${points(balance)} au plus.` : `C’est plus que ton solde de ${points(balance)}.`;
    else if (wanted < minimum) problem = `Le minimum est ${points(minimum)}.`;
  }
  const error = problem ?? refusal;
  const ready = digits !== "" && !problem;

  async function submit(code: string) {
    if (!ready || submitting) return;
    setRefusal(null);
    setSubmitting(true);
    try {
      const { duplicate } = await walletApi.createWithdrawalRequest({
        points: wanted,
        note: note.trim() || undefined,
        code,
        idempotencyKey: idempotencyKey.current,
      });
      idempotencyKey.current = newId();
      setAsking(false);
      setTyped("");
      setNote("");
      toast.success(
        duplicate
          ? "Cette demande était déjà envoyée."
          : "Demande envoyée. Tes points sont mis de côté.",
      );
      onChanged();
    } catch (reason) {
      setRefusal(errorText(reason));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,560px)_minmax(0,1fr)] lg:gap-8">
      {closed ? (
        <section className={cn(CARD, "pt-[18px] pb-9 lg:pt-8 lg:pb-7")}>
          <h2 className={CARD_TITLE}>Retirer des points</h2>
          {ways}
          <p className="mt-3 rounded-[14px] bg-[#fff0bf] px-4 py-3 text-[15px] leading-5 font-semibold text-[#6b4700] lg:mt-5 lg:text-[17px] lg:leading-6">
            Les retraits sont fermés pour le moment. Tes points restent à toi.
          </p>
        </section>
      ) : (
      <form
        className={cn(CARD, "pt-[18px] pb-9 lg:pt-8 lg:pb-7")}
        onSubmit={(event) => {
          event.preventDefault();
          if (ready) setAsking(true);
        }}
      >
        <h2 className={CARD_TITLE}>Retirer des points</h2>
        {ways}
        <CanWithdraw balance={balance} gift={gift} className="mt-1.5" />

        <label htmlFor="withdraw-points" className={cn(LABEL, "mt-3.5 lg:mt-5")}>
          Points à retirer
        </label>
        <div className="relative mt-1.5">
          <input
            id="withdraw-points"
            inputMode="numeric"
            autoComplete="off"
            value={typed}
            aria-invalid={error !== null}
            aria-describedby="withdraw-minimum withdraw-help"
            onChange={(event) => {
              setTyped(event.target.value);
              setRefusal(null);
            }}
            className={cn(
              FIELD,
              "h-[53px] pr-36 text-base font-bold lg:h-[60px] lg:pr-44 lg:text-[21px]",
            )}
          />
          <span
            id="withdraw-minimum"
            className={cn(
              GREY,
              "pointer-events-none absolute inset-y-0 right-4 flex items-center text-[15px] lg:text-[17px]",
            )}
          >
            minimum {count(minimum)}
          </span>
        </div>
        <p
          id="withdraw-help"
          aria-live="polite"
          className={cn(
            "mt-1 text-[13px] leading-5 lg:mt-1.5 lg:text-[15px]",
            error ? "font-semibold text-[#a51d12]" : GREY,
          )}
        >
          {error ?? wide(pointPrices(settings, view).sell)}
        </p>

        <p className="mt-3 rounded-[14px] bg-[#f1edfb] px-4 py-[11px] lg:mt-4 lg:flex lg:h-[73px] lg:items-center lg:justify-between lg:rounded-[18px] lg:px-6 lg:py-0">
          <span className={cn(GREY, "block text-[15px] leading-6 lg:text-[18px]")}>
            Tu recevras environ
          </span>
          <strong
            className={cn(LILITA, "block text-[24px] leading-7 font-normal lg:text-[32px]")}
          >
            {worth(ready ? wanted : 0)}
          </strong>
        </p>

        <label htmlFor="withdraw-note" className={cn(LABEL, "mt-3 lg:mt-5")}>
          Note, si tu veux
        </label>
        <textarea
          id="withdraw-note"
          maxLength={NOTE_MAX}
          value={note}
          placeholder="Numéro pour te payer, précisions"
          onChange={(event) => setNote(event.target.value)}
          className={cn(
            FIELD,
            "mt-1.5 block h-[77px] resize-none py-3 text-base leading-5 placeholder:text-[15px] lg:h-[83px] lg:text-[17px] lg:placeholder:text-[17px]",
          )}
        />
        {note.length >= NOTE_MAX - 40 && (
          <p className={cn(GREY, "mt-1 text-right text-sm")}>
            {note.length} / {NOTE_MAX}
          </p>
        )}

        <button
          type="submit"
          disabled={!ready || submitting}
          className={cn(
            BUTTON,
            BUTTON_YELLOW,
            "mt-[22px] h-[54px] w-full cursor-pointer text-[23px] shadow-[0_5px_0_#b87c00] focus-visible:outline-[#5b3fd0] disabled:cursor-not-allowed disabled:bg-[#e4deef] disabled:bg-none disabled:text-[#9b90b8] disabled:shadow-none lg:mt-4 lg:h-[58px] lg:text-[26px]",
          )}
        >
          {submitting ? "Envoi…" : "Demander le retrait"}
        </button>
      </form>
      )}
      {asking && (
        <SecretCodeCard
          what={`Retirer ${points(wanted)}`}
          pending={submitting}
          problem={refusal}
          onCode={(code) => void submit(code)}
          onClose={() => {
            setAsking(false);
            setRefusal(null);
          }}
        />
      )}

      <div>
        <section className={cn(CARD, "pt-[19px] pb-[26px] lg:pt-8 lg:pb-7")}>
          <h2 className={CARD_TITLE}>Mes demandes</h2>
          {requests.length === 0 ? (
            <p className={cn(GREY, "mt-4 text-[15px] lg:text-[17px]")}>
              Tu n’as encore rien demandé.
            </p>
          ) : (
            <ul className={cn(LINES, "mt-1.5 lg:mt-0")}>
              {requests.map((request) => {
                const { label, tone } = STATES[request.status];
                const money = wide(payoutText(request, settings, view));
                return (
                  <li
                    key={request.id}
                    className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 py-[15px] first:pt-4 lg:grid-cols-[190px_minmax(0,1fr)_auto] lg:py-3.5"
                  >
                    <strong className="text-base lg:text-[19px]">
                      {points(request.amountMinor)}
                    </strong>
                    <span className={cn(GREY, "text-[17px] max-lg:hidden")}>{money}</span>
                    <span className="justify-self-end">
                      <Pill tone={tone}>{label}</Pill>
                    </span>
                    <span
                      className={cn(
                        GREY,
                        "col-span-full flex justify-between gap-4 text-[13px] leading-5 lg:text-[15px]",
                      )}
                    >
                      <span className="shrink-0">
                        {formatDate(request.createdAt)}
                        <span className="lg:hidden">, {money}</span>
                      </span>
                      <span className="text-right wrap-anywhere">{noteOf(request)}</span>
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
        <p className="mt-5 pl-8 text-[17px] text-[#cfc4f3] max-lg:hidden">
          En attente, approuvée, puis payée. Si elle est refusée, tes points te sont
          rendus.
        </p>
      </div>
    </div>
  );
}
