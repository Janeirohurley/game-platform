"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";

import { Coin } from "@/components/coins";
import { CurrencySelect, Flag } from "@/components/wallet/currency-select";
import { wide } from "@/components/wallet/wallet-shared";
import { updateWalletSettingsAction } from "@/lib/admin/points-actions";
import { parseInteger } from "@/lib/admin/url-params";
import { currencyExponent } from "@/lib/wallet/currencies";
import { convertMinor, type Rates } from "@/lib/wallet/rates";
import { formatMoney } from "@/lib/wallet/money";
import { pointPrices } from "@/lib/wallet/prices";
import { cn } from "cn";
import { AdminIcon } from "./icons";
import { useAdminAction } from "./modal";
import { BLOCK, BUTTON_LILITA, BUTTON_MAUVE, count, FIELD, HINT, LABEL, LINK, SMALL, TITLE } from "./ui";

export interface WalletSettingsFormValues {
  currency: string;
  /** Null until a price is chosen. */
  buyMinorPerPoint: number | null;
  sellMinorPerPoint: number;
  minWithdrawalPoints: number;
  contactInstructions: string;
}

type NumberName = Exclude<keyof WalletSettingsFormValues, "currency" | "contactInstructions">;

function NumberField({
  name,
  label,
  unit,
  value,
  onChange,
  invalid,
  placeholder,
  hint,
  missing,
}: {
  name: NumberName;
  label: string;
  unit: string;
  value: string;
  onChange: (value: string) => void;
  invalid: boolean;
  placeholder?: string;
  hint?: ReactNode;
  /** Nothing chosen yet: it calls for an answer. */
  missing?: boolean;
}) {
  return (
    <div className="min-w-0">
      <label htmlFor={name} className={LABEL}>
        {label}
      </label>
      <div className="relative mt-2">
        <input
          id={name}
          inputMode="numeric"
          autoComplete="off"
          value={value}
          placeholder={placeholder}
          onChange={(event) => onChange(event.target.value)}
          aria-invalid={invalid}
          aria-describedby={`${name}-unit${hint ? ` ${name}-hint` : ""}`}
          className={cn(FIELD, "h-12 pr-20", missing && "border-[2.5px] border-[#c98a05]")}
        />
        <span id={`${name}-unit`} className="pointer-events-none absolute inset-y-0 right-4 flex items-center text-[15px] font-semibold text-[#6b6380]">
          {unit}
        </span>
      </div>
      {hint && (
        <p id={`${name}-hint`} className={cn(HINT, "mt-1.5", invalid ? "font-semibold text-[#a92318]" : missing && "font-semibold text-[#6e4a00]")}>
          {hint}
        </p>
      )}
    </div>
  );
}

const CARD = cn(BLOCK, "px-4 pt-3.5 pb-4 lg:px-6 lg:pt-[17px] lg:pb-3");
const decimals = (value: number) => value.toLocaleString("fr-FR", value < 1 ? { maximumSignificantDigits: 2 } : { maximumFractionDigits: 2 });
/** « 1 USD = 6 340,57 BIF »: the stronger of the two first. */
function rateText(from: string, to: string, { perDollar }: Rates) {
  const [one, other] = perDollar[from] < perDollar[to] ? [from, to] : [to, from];
  return `1 ${one} = ${decimals(perDollar[other] / perDollar[one])} ${other}`;
}
const WHOLE = "Un nombre entier, plus grand que 0.";

/** Every rate of the points. The server checks the values again. */
export function WalletSettingsForm({
  initial,
  rates,
  lastChange,
}: {
  initial: WalletSettingsFormValues;
  /** Null: the rates service does not answer. */
  rates: Rates | null;
  lastChange: string | null;
}) {
  const [currency, setCurrency] = useState(initial.currency);
  const [texts, setTexts] = useState<Record<NumberName, string>>({
    buyMinorPerPoint: initial.buyMinorPerPoint === null ? "" : count(initial.buyMinorPerPoint),
    sellMinorPerPoint: count(initial.sellMinorPerPoint),
    minWithdrawalPoints: count(initial.minWithdrawalPoints),
  });
  const [contactInstructions, setContactInstructions] = useState(initial.contactInstructions);
  // The prices as somebody typed them: every conversion starts from here, so
  // that going through several currencies never adds up the roundings.
  const [typed, setTyped] = useState({ currency: initial.currency, buyMinorPerPoint: texts.buyMinorPerPoint, sellMinorPerPoint: texts.sellMinorPerPoint });
  const { pending, run } = useAdminAction();

  const converted = (name: "buyMinorPerPoint" | "sellMinorPerPoint", to: string) =>
    rates ? convertMinor(parseInteger(typed[name]), typed.currency, to, rates) : 0;
  const changeCurrency = (to: string) => {
    setCurrency(to);
    // Under half a unit, there is no honest price to propose: it stays empty.
    const price = (name: "buyMinorPerPoint" | "sellMinorPerPoint") =>
      to === typed.currency ? typed[name] : count(Math.round(converted(name, to))).replace(/^0$/, "");
    setTexts((current) => ({ ...current, buyMinorPerPoint: price("buyMinorPerPoint"), sellMinorPerPoint: price("sellMinorPerPoint") }));
  };

  const values = {
    currency,
    buyMinorPerPoint: texts.buyMinorPerPoint.trim() ? parseInteger(texts.buyMinorPerPoint) : null,
    sellMinorPerPoint: parseInteger(texts.sellMinorPerPoint),
    minWithdrawalPoints: parseInteger(texts.minWithdrawalPoints),
    contactInstructions: contactInstructions.trim(),
  };
  const { buyMinorPerPoint: buy, sellMinorPerPoint: sell } = values;

  const valid =
    buy !== 0 &&
    sell > 0 &&
    values.minWithdrawalPoints > 0;

  const money = (minor: number) =>
    Number.isSafeInteger(minor) ? wide(formatMoney(minor, currency)) : "—";
  const prices = pointPrices(values);
  // USD, EUR… are entered in cents, BIF has none.
  const unit = currencyExponent(currency) ? `cent. ${currency}` : currency;

  const field = (name: NumberName) => ({
    name,
    value: texts[name],
    onChange: (value: string) => {
      const next = { ...texts, [name]: value };
      setTexts(next);
      if (name === "buyMinorPerPoint" || name === "sellMinorPerPoint") {
        setTyped({ currency, buyMinorPerPoint: next.buyMinorPerPoint, sellMinorPerPoint: next.sellMinorPerPoint });
      }
    },
  });
  const example = (label: string, value: string) => (
    <div className="flex justify-between gap-3 text-[15px] leading-[30px]">
      <dt className="text-[#6b6380]">{label}</dt>
      <dd className="font-bold whitespace-nowrap">{value}</dd>
    </div>
  );

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        if (!valid) return;
        setTyped({ currency, buyMinorPerPoint: texts.buyMinorPerPoint, sellMinorPerPoint: texts.sellMinorPerPoint });
        void run(() => updateWalletSettingsAction(values));
      }}
      className="grid items-start gap-3 lg:gap-4 xl:grid-cols-[minmax(0,1fr)_388px]"
    >
      <section className={cn(CARD, "lg:pb-6")}>
        <h2 className={TITLE}>Prix d’un point</h2>
        <div className="mt-2.5 grid gap-3 md:grid-cols-2 lg:mt-4 lg:gap-4">
          <NumberField
            {...field("buyMinorPerPoint")}
            label="Le joueur achète 1 point à"
            unit={unit}
            placeholder="Pas encore fixé"
            invalid={buy === 0}
            missing={buy === null}
            hint={buy === null ? "À remplir pour afficher le prix." : buy === 0 ? WHOLE : `1 000 points coûtent ${money(buy * 1000)}.`}
          />
          <NumberField
            {...field("sellMinorPerPoint")}
            label="Tu rachètes 1 point à"
            unit={unit}
            invalid={sell === 0}
            hint={sell === 0 ? WHOLE : `1 000 points font ${money(sell * 1000)}.`}
          />
        </div>
        <div aria-live="polite">
          {currency !== typed.currency && (
            <p className="mt-4 rounded-[14px] bg-[#fff0bf] px-4 py-3 text-[14px] leading-5 font-semibold text-[#6e4a00] lg:text-[15px]">
              {rates ? (
                <>
                  Prix convertis au taux du {new Date(rates.at).toLocaleString("fr-FR", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" })} (yadio.io) : {rateText(typed.currency, currency, rates)}.{" "}
                  {parseInteger(typed.sellMinorPerPoint) > 0 && (
                    <>
                      Rachat exact : {decimals(converted("sellMinorPerPoint", currency))} {unit}
                      {sell > 0 ? ", arrondi." : ". C’est trop petit pour cette monnaie : choisis un prix toi-même."}{" "}
                    </>
                  )}
                  Vérifie avant d’enregistrer.
                </>
              ) : (
                "Le service des taux ne répond pas. Écris les prix toi-même."
              )}
            </p>
          )}
        </div>
        <p
          role={prices.losing ? "alert" : undefined}
          className={cn(
            "mt-4 flex items-center gap-3.5 rounded-[14px] px-4 py-3.5 text-[14px] leading-5 font-semibold lg:text-[15px]",
            prices.losing ? "bg-[#fde8e5] text-[#a92318]" : "bg-[#f1edfb]",
          )}
        >
          <AdminIcon name="warning" className={cn("size-5 max-lg:hidden", !prices.losing && "text-[#5b3fd0]")} />
          {prices.losing
            ? "Attention, tu perds de l’argent : tu rachètes un point plus cher que son prix d’achat."
            : "Le prix d’achat doit être au moins égal au prix de rachat, sinon tu perds de l’argent."}
        </p>
      </section>

      <aside className="grid gap-3 max-xl:order-1 md:max-xl:grid-cols-2 lg:gap-4 xl:col-start-2 xl:row-span-4 xl:row-start-1">
        <section className={cn(CARD, "max-md:hidden lg:pb-5")}>
          <h2 className={TITLE}>Ce que le joueur voit</h2>
          <dl className="mt-3 divide-y divide-white/15 rounded-[18px] bg-[#14102b] px-[18px] text-[16.5px] font-bold text-white">
            <div className="flex min-h-[60px] flex-wrap items-center justify-between gap-x-3 py-2">
              <dt className="flex items-center gap-2.5">
                <Coin className="w-[26px]" /> Acheter
              </dt>
              <dd className="text-[#ffd54a]">{buy === 0 ? "—" : wide(prices.buy)}</dd>
            </div>
            <div className="flex min-h-[60px] flex-wrap items-center justify-between gap-x-3 py-2">
              <dt className="flex items-center gap-2.5">
                <Coin tone="purple" className="w-[26px]" /> Retirer
              </dt>
              <dd className="text-[#ffd54a]">{sell === 0 ? "—" : wide(prices.sell)}</dd>
            </div>
          </dl>
          <h3 className="mt-4 text-[15px] font-bold">Exemple</h3>
          <dl className="mt-1">
            {example("1 000 points achetés", buy ? money(buy * 1000) : "à fixer")}
            {example("1 000 points retirés", sell ? money(sell * 1000) : "à fixer")}
            {example("Ta marge", buy && sell ? money((buy - sell) * 1000) : "à fixer")}
          </dl>
        </section>
        <section className={cn(CARD, "self-start lg:pb-[18px]")}>
          <div className="flex min-h-7 items-center justify-between gap-3">
            <h2 className="text-base font-bold">Monnaie</h2>
            <span className="flex items-center gap-3">
              <Flag code={currency} className="-mr-1 size-6" />
              <strong>{currency}</strong>
              <CurrencySelect
                value={currency}
                onChange={changeCurrency}
                aria-describedby="currency-hint"
                className={cn(BUTTON_MAUVE, SMALL, "border-0 text-[#14102b] data-[size=default]:h-9 max-lg:data-[size=default]:h-11")}
              >
                Changer
              </CurrencySelect>
            </span>
          </div>
          <p id="currency-hint" className={cn(HINT, "mt-2")}>
            La changer touche toutes les nouvelles demandes.
          </p>
        </section>
      </aside>

      <section className={CARD}>
        <h2 className={TITLE}>Limites</h2>
        <div className="mt-2.5 grid gap-3 md:grid-cols-3 lg:gap-4">
          <NumberField
            {...field("minWithdrawalPoints")}
            label="Retrait le plus petit"
            unit="points"
            invalid={values.minWithdrawalPoints === 0}
            hint={values.minWithdrawalPoints === 0 ? WHOLE : undefined}
          />
          <p className={cn(HINT, "self-end pb-3 md:col-span-2")}>
            Les limites des entrées sont dans l’onglet{" "}
            <Link href="/admin/settings?onglet=payantes" className={LINK}>
              Parties payantes
            </Link>
            .
          </p>
        </div>
      </section>

      <section className={CARD}>
        <h2 className={TITLE}>Comment payer</h2>
        <label htmlFor="contact" className={cn(LABEL, "mt-2.5")}>
          Consigne lue par les joueurs
        </label>
        <textarea
          id="contact"
          value={contactInstructions}
          onChange={(event) => setContactInstructions(event.target.value)}
          placeholder="Où envoyer l’argent, et quelle référence donner…"
          className={cn(FIELD, "mt-2 block h-[84px] py-3")}
        />
      </section>

      <div className="flex flex-wrap items-center gap-x-6 gap-y-3 max-xl:order-2">
        <button type="submit" disabled={!valid || pending} className={cn(BUTTON_LILITA, "h-[50px] w-full lg:w-60")}>
          {pending ? "Un instant…" : "Enregistrer"}
        </button>
        <p className={cn(HINT, "max-lg:w-full max-lg:text-center", !valid && "font-semibold text-[#a92318]")}>
          {valid ? lastChange && `Dernier changement : ${lastChange}` : "Corrige les cases en rouge avant d’enregistrer."}
        </p>
      </div>
    </form>
  );
}
