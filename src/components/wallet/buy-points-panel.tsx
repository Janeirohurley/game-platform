"use client";

import { useRef, useState, type ReactNode } from "react";
import { Check } from "lucide-react";
import { toast } from "sonner";

import { BUTTON, BUTTON_YELLOW, FOCUS } from "@/components/arcade-styles";
import { TwoPiles } from "@/components/coins";
import { ClosedShop } from "./closed-shop";
import { newId } from "@/lib/new-id";
import { walletApi, type DepositDto, type WalletSettingsDto } from "@/lib/wallet/api-client";
import { formatMoney, parseMajorToMinor } from "@/lib/wallet/money";
import { pointPrices, pointsFor } from "@/lib/wallet/prices";
import type { MoneyView } from "@/lib/wallet/rates";
import { cn } from "cn";
import {
  BUTTON_MAUVE,
  CARD,
  CARD_TITLE,
  errorText,
  FIELD,
  formatDate,
  LILITA,
  LINES,
  Pill,
  points,
  showWalletError,
  wide,
} from "./wallet-shared";

const STEPS = [
  { title: "Tu paies", text: "Hors du site, comme indiqué dans la consigne." },
  { title: "Tu écris la référence", text: "Elle est dans le message de ton paiement." },
  { title: "Tes points arrivent", text: "Après vérification. Tu les vois dans ton historique." },
];

const STATES = {
  pending: { label: "En attente", tone: "wait" },
  received: { label: "Reçus", tone: "good" },
  refused: { label: "Refusée", tone: "bad" },
  cancelled: { label: "Annulée", tone: "plain" },
} as const;

const GREY = "text-[#6b6380]";
const LABEL = "block text-[15px] leading-5 font-bold lg:text-[17px]";
const INPUT = cn(FIELD, "mt-1.5 h-[53px] text-base font-bold placeholder:font-medium lg:h-[58px] lg:text-[19px]");

/** Null: this is not an amount. */
function readMoneyText(text: string, currency: string): number | null {
  try {
    return parseMajorToMinor(text, currency);
  } catch {
    return null;
  }
}

/** The payment happens outside the site: here the player only says how to find it. */
export function BuyPointsPanel({
  settings,
  view,
  deposits,
  ways,
  closed,
  onChanged,
}: {
  /** By an administrator: nothing new, the purchases already sent stay. */
  closed: boolean;
  /** « Le système » or « Un agent », while the agents are open. */
  ways?: ReactNode;
  settings: WalletSettingsDto;
  view: MoneyView | null;
  deposits: DepositDto[];
  onChanged: () => void;
}) {
  const instructions = settings.contactInstructions.trim();
  const open = !closed && instructions !== "" && settings.buyMinorPerPoint !== null;

  return (
    <div className="grid items-start gap-[21px] lg:grid-cols-[minmax(0,560px)_minmax(0,1fr)] lg:gap-[66px]">
      <section className={cn(CARD, "pt-[18px] pb-[26px] lg:pt-8 lg:pb-10")}>
        <h2 className={CARD_TITLE}>Acheter des points</h2>
        {ways}
        <p className="mt-3 flex min-h-[52px] flex-wrap items-center justify-between gap-x-4 rounded-[14px] bg-[#fff0bf] px-4 lg:mt-5 lg:min-h-[76px] lg:rounded-[18px] lg:px-6">
          <span className="text-[15px] font-medium text-[#6b4700] lg:text-[18px]">Prix d’achat</span>
          <strong className="text-[17px] lg:text-[23px]">{wide(pointPrices(settings, view).buy)}</strong>
        </p>
        {open ? (
          <BuyForm settings={settings} instructions={instructions} onSent={onChanged} />
        ) : closed || !instructions ? (
          <ClosedShop title="Achats fermés">{closed ? "Reviens un peu plus tard." : "Ils ne sont pas encore ouverts."}</ClosedShop>
        ) : (
          <p className="mt-3 rounded-[16px] border-2 border-[#d5cee9] bg-white px-4 py-3.5 text-[15px] leading-6 whitespace-pre-line wrap-anywhere lg:mt-5 lg:rounded-[20px] lg:px-[22px] lg:py-5 lg:text-[18px] lg:leading-[30px]">
            {instructions}
          </p>
        )}
        <p className="mt-5 flex items-center gap-2 text-[15px] font-medium text-[#0b6b3a] lg:mt-6 lg:gap-3 lg:text-[17px]">
          <Check className="size-5 lg:size-6" strokeWidth={2.4} aria-hidden="true" />
          Aucun prélèvement automatique
        </p>
      </section>

      <div className="grid gap-[21px] lg:gap-10">
        {deposits.length > 0 && (
          <section className={cn(CARD, "pt-[19px] pb-3 lg:pt-8 lg:pb-5")}>
            <h2 className={CARD_TITLE}>Mes achats</h2>
            <ul className={cn(LINES, "mt-1.5")}>
              {deposits.map((deposit) => (
                <Purchase key={deposit.id} deposit={deposit} onChanged={onChanged} />
              ))}
            </ul>
          </section>
        )}
        <div className={cn("relative", closed && "opacity-45")}>
          <Steps />
          <TwoPiles className="absolute top-[130px] -right-[15px] hidden w-[165px] xl:block" />
        </div>
      </div>
    </div>
  );
}

function BuyForm({
  settings: { currency, buyMinorPerPoint },
  instructions,
  onSent,
}: {
  settings: WalletSettingsDto;
  instructions: string;
  onSent: () => void;
}) {
  const [money, setMoney] = useState("");
  const [reference, setReference] = useState("");
  const [payer, setPayer] = useState("");
  const [sending, setSending] = useState(false);
  const [refusal, setRefusal] = useState<string | null>(null);
  /** The same key until the server answers: a second send is not a second purchase. */
  const idempotencyKey = useRef(newId());

  const moneyMinor = readMoneyText(money, currency);
  const amount = moneyMinor === null ? null : pointsFor(moneyMinor, buyMinorPerPoint);
  const wrong = money.trim() !== "" && amount === null;
  const ready = amount !== null && reference.trim() !== "" && payer.trim() !== "";

  async function send() {
    if (!ready || moneyMinor === null || sending) return;
    setRefusal(null);
    setSending(true);
    try {
      const { duplicate } = await walletApi.createDeposit({
        moneyMinor,
        currency,
        points: amount,
        reference,
        payerNumber: payer,
        idempotencyKey: idempotencyKey.current,
      });
      idempotencyKey.current = newId();
      setMoney("");
      setReference("");
      toast.success(duplicate ? "Cet achat était déjà envoyé." : "Envoyé. Tes points arrivent après vérification.");
      onSent();
    } catch (reason) {
      setRefusal(errorText(reason));
      // The price of the screen may be an old one.
      onSent();
    } finally {
      setSending(false);
    }
  }

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        void send();
      }}
    >
      <label htmlFor="buy-money" className={cn(LABEL, "mt-4 lg:mt-6")}>
        Combien tu paies ?
      </label>
      <div className="relative">
        <input
          id="buy-money"
          inputMode="decimal"
          autoComplete="off"
          value={money}
          aria-invalid={wrong}
          aria-describedby="buy-points"
          onChange={(event) => setMoney(event.target.value)}
          className={cn(INPUT, "pr-16")}
        />
        <span className={cn(GREY, "pointer-events-none absolute right-4 bottom-0 flex h-[53px] items-center lg:h-[58px]")}>
          {currency}
        </span>
      </div>
      <p
        id="buy-points"
        aria-live="polite"
        className={cn(
          "mt-2.5 flex min-h-[50px] flex-wrap items-center justify-between gap-x-4 rounded-[14px] px-4 py-2 text-[15px] leading-5 lg:min-h-[62px] lg:px-6 lg:text-[18px]",
          wrong ? "bg-[#fde8e5] font-semibold text-[#a51d12]" : "bg-[#f1edfb]",
        )}
      >
        {wrong ? (
          `Écris un montant qui se divise par ${wide(formatMoney(buyMinorPerPoint!, currency))}.`
        ) : (
          <>
            <span className={GREY}>Tu recevras</span>
            <strong className={cn(LILITA, "text-[22px] leading-7 font-normal lg:text-[28px]")}>{points(amount ?? 0)}</strong>
          </>
        )}
      </p>

      <h3 className={cn(LABEL, "mt-5 lg:mt-7")}>1. Envoie l’argent</h3>
      <p className="mt-1.5 rounded-[16px] border-2 border-[#d5cee9] bg-white px-4 py-3 text-[15px] leading-6 whitespace-pre-line wrap-anywhere lg:text-[17px] lg:leading-7">
        {instructions}
      </p>

      <h3 className={cn(LABEL, "mt-5 lg:mt-7")}>2. Dis-nous comment te retrouver</h3>
      <label htmlFor="buy-reference" className={cn(GREY, "mt-2 block text-[14px] font-medium lg:text-[16px]")}>
        Référence du paiement
      </label>
      <input
        id="buy-reference"
        autoComplete="off"
        autoCapitalize="characters"
        spellCheck={false}
        maxLength={60}
        value={reference}
        placeholder="Dans le message reçu"
        onChange={(event) => setReference(event.target.value)}
        className={INPUT}
      />
      <label htmlFor="buy-payer" className={cn(GREY, "mt-3 block text-[14px] font-medium lg:text-[16px]")}>
        Numéro qui a payé
      </label>
      <input
        id="buy-payer"
        type="tel"
        autoComplete="tel"
        maxLength={30}
        value={payer}
        onChange={(event) => setPayer(event.target.value)}
        className={INPUT}
      />
      <p className={cn(GREY, "mt-1.5 text-[13px] leading-5 lg:text-[15px]")}>Une référence ne sert qu’une fois.</p>

      {refusal && (
        <p role="alert" className="mt-3 rounded-[14px] bg-[#fde8e5] px-4 py-2.5 text-[15px] leading-5 font-semibold text-[#a51d12]">
          {refusal}
        </p>
      )}
      <button
        type="submit"
        disabled={!ready || sending}
        className={cn(
          BUTTON,
          BUTTON_YELLOW,
          "mt-[18px] h-[54px] w-full cursor-pointer text-[23px] shadow-[0_5px_0_#b87c00] focus-visible:outline-[#5b3fd0] disabled:cursor-not-allowed disabled:bg-[#e4deef] disabled:bg-none disabled:text-[#9b90b8] disabled:shadow-none lg:h-[58px] lg:text-[26px]",
        )}
      >
        {sending ? "Envoi…" : "J’ai payé"}
      </button>
    </form>
  );
}

function Purchase({ deposit, onChanged }: { deposit: DepositDto; onChanged: () => void }) {
  const [cancelling, setCancelling] = useState(false);
  const { label, tone } = STATES[deposit.status];

  async function cancel() {
    setCancelling(true);
    try {
      await walletApi.cancelDeposit(deposit.id);
      toast.success("Demande annulée.");
    } catch (error) {
      showWalletError(error);
    } finally {
      setCancelling(false);
      onChanged();
    }
  }

  return (
    <li className="py-[15px] lg:py-4">
      <div className="flex items-center justify-between gap-4">
        <p className="min-w-0">
          <strong className="text-base lg:text-[19px]">{points(deposit.amountMinor)}</strong>{" "}
          <span className={cn(GREY, "text-[14px] lg:text-[17px]")}>
            pour {wide(formatMoney(deposit.moneyMinor, deposit.moneyCurrency))}
          </span>
        </p>
        <Pill tone={tone}>{label}</Pill>
      </div>
      <p className={cn(GREY, "mt-0.5 text-[13px] leading-5 wrap-anywhere lg:text-[15px]")}>
        {formatDate(deposit.createdAt)}, réf. {deposit.reference}
        {deposit.adminNote && <span className="block font-semibold text-[#a51d12]">{deposit.adminNote}</span>}
      </p>
      {deposit.status === "pending" && (
        <button
          type="button"
          disabled={cancelling}
          onClick={() => void cancel()}
          aria-label={`Annuler l’achat ${deposit.reference}`}
          className={cn(BUTTON_MAUVE, FOCUS, "mt-2.5 h-11 w-full text-[15px] focus-visible:outline-[#5b3fd0] disabled:opacity-60")}
        >
          Annuler ma demande
        </button>
      )}
    </li>
  );
}

function Steps() {
  return (
    <ol className="px-[5px] lg:px-0 lg:pt-3">
      {STEPS.map(({ title, text }, index) => (
        <li key={title} className="group relative flex h-[98px] gap-4 last:h-auto lg:h-[140px] lg:gap-[29px]">
          <span
            aria-hidden="true"
            className="absolute top-[62px] bottom-0 left-[25px] w-[5px] bg-[radial-gradient(circle,#ffd54a_2.5px,transparent_3px)] bg-size-[5px_16px] group-last:hidden lg:top-[84px] lg:left-[35px] lg:w-[7px] lg:bg-[radial-gradient(circle,#ffd54a_3.2px,transparent_3.7px)] lg:bg-size-[7px_20px]"
          />
          <span
            aria-hidden="true"
            className={cn(
              LILITA,
              "grid size-[54px] shrink-0 place-items-center rounded-full bg-[#ffd54a] text-[29px] text-[#14102b] shadow-[0_4px_0_#b87c00] lg:size-[76px] lg:text-[40px] lg:shadow-[0_6px_0_#b87c00]",
            )}
          >
            {index + 1}
          </span>
          <div className="pt-[5px] lg:pt-[8px]">
            <h3 className={cn(LILITA, "text-[22px] leading-none lg:text-[30px]")}>{title}</h3>
            <p className="mt-[5px] text-[15px] leading-5 text-[#cfc4f3] lg:mt-2 lg:text-[18px] lg:leading-6">{text}</p>
          </div>
        </li>
      ))}
    </ol>
  );
}
