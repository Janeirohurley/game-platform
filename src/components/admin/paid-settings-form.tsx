"use client";

import { useState, type ReactNode } from "react";

import { Switch } from "@/components/ui/switch";
import { wide } from "@/components/wallet/wallet-shared";
import { updatePaidSettingsAction } from "@/lib/admin/paid-actions";
import { rakeText } from "@/lib/games/paid";
import { formatMoney } from "@/lib/wallet/money";
import type { PaidSettings } from "@/lib/wallet/settings";
import { cn } from "cn";
import { AdminIcon } from "./icons";
import { useAdminAction } from "./modal";
import { BLOCK, BUTTON_LILITA, Choices, count, FIELD, HINT, LABEL, TITLE } from "./ui";

const CARD = cn(BLOCK, "px-4 pt-3.5 pb-4 lg:px-6 lg:pt-[17px] lg:pb-6");
const QUICK = ["Premier", "Deuxième", "Troisième"];

/** Empty: null. Not a whole number above zero: NaN. */
function read(text: string): number | null {
  const digits = text.replace(/\s/g, "");
  if (!digits) return null;
  return /^\d{1,13}$/.test(digits) && Number(digits) > 0 ? Number(digits) : NaN;
}

/** « 2,5 » is 250. Empty: null. Not between 0 and 100: NaN. */
function readPart(text: string): number | null {
  const number = text.replace(/\s/g, "").replace(",", ".");
  if (!number) return null;
  const bps = /^\d{1,2}(\.\d{1,2})?$/.test(number) ? Math.round(Number(number) * 100) : NaN;
  return bps > 0 ? bps : NaN;
}

function Note({ children }: { children: ReactNode }) {
  return (
    <p aria-live="polite" className="mt-3 flex items-center gap-3 rounded-xl bg-[#f1edfb] px-3.5 py-2.5 text-[15px] leading-5 font-semibold lg:mt-4">
      <AdminIcon name="warning" className="size-5 shrink-0 text-[#5b3fd0]" />
      <span>{children}</span>
    </p>
  );
}

function Field({
  label,
  unit,
  text,
  onChange,
  problem,
  className,
  tight = false,
}: {
  label: string;
  unit: string;
  text: string;
  onChange: (text: string) => void;
  problem?: string;
  className?: string;
  /** Three on a phone: the unit is only read aloud there. */
  tight?: boolean;
}) {
  const id = `paid-${label.replace(/\W/g, "-")}`;
  return (
    <div className={cn("min-w-0", className)}>
      <label htmlFor={id} className={LABEL}>
        {label}
      </label>
      <div className="relative mt-2">
        <input
          id={id}
          inputMode={unit === "%" ? "decimal" : "numeric"}
          autoComplete="off"
          value={text}
          placeholder="À choisir"
          onChange={(event) => onChange(event.target.value)}
          aria-invalid={problem !== undefined}
          aria-describedby={`${id}-unit${problem ? ` ${id}-hint` : ""}`}
          className={cn(FIELD, "h-12", unit === "%" ? "pr-10" : "pr-17", tight && "max-sm:px-3")}
        />
        <span id={`${id}-unit`} className={cn("pointer-events-none absolute inset-y-0 right-4 flex items-center text-[15px] font-semibold text-[#6b6380]", tight && "max-sm:sr-only")}>
          {unit}
        </span>
      </div>
      {problem && (
        <p id={`${id}-hint`} className={cn(HINT, "mt-1.5 font-semibold text-[#a92318]")}>
          {problem}
        </p>
      )}
    </div>
  );
}

/** The rules of the paid matches. Nothing is chosen in advance; the server checks again. */
export function PaidSettingsForm({
  initial,
  price,
  lastChange,
}: {
  initial: PaidSettings;
  /** What a point costs, null while nobody chose it. */
  price: { minor: number; currency: string } | null;
  lastChange: string | null;
}) {
  const [open, setOpen] = useState(initial.paidOpen);
  const [part, setPart] = useState(
    initial.paidRakeBps === null ? undefined : initial.paidRakeBps > 0 ? ("some" as const) : ("none" as const),
  );
  const [partText, setPartText] = useState(initial.paidRakeBps ? rakeText(initial.paidRakeBps) : "");
  const [seconds, setSeconds] = useState(
    initial.paidReturnSeconds === null ? undefined : (String(initial.paidReturnSeconds) as "30" | "120"),
  );
  const [minText, setMinText] = useState(count(initial.minStakePoints));
  const [maxText, setMaxText] = useState(count(initial.maxStakePoints));
  const [quick, setQuick] = useState(QUICK.map((_, index) => {
    const value = initial.paidQuickPrices?.[index];
    return value ? count(value) : "";
  }));
  const { pending, run } = useAdminAction();

  const rake = part === "none" ? 0 : part === "some" ? readPart(partText) : null;
  const min = read(minText);
  const max = read(maxText);
  const prices = quick.map(read);
  const missing = [rake, seconds ?? null].filter((choice) => choice === null).length;

  const limitProblem = (value: number | null) =>
    value ? undefined : "Un nombre entier, plus grand que 0.";
  const maxProblem =
    limitProblem(max) ?? (min && max! < min ? "Pas plus petite que l’entrée la plus petite." : undefined);
  const priceProblem = (value: number | null) =>
    value === null
      ? undefined
      : Number.isNaN(value) || (min && value < min) || (max && value > max)
        ? "Entre les deux limites."
        : undefined;
  const valid =
    !Number.isNaN(rake) && !limitProblem(min) && !maxProblem && !prices.some(priceProblem);
  const ready = valid && missing === 0;

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        if (!valid) return;
        void run(() =>
          updatePaidSettingsAction({
            paidOpen: open && ready,
            paidRakeBps: rake,
            paidReturnSeconds: seconds ? Number(seconds) : null,
            minStakePoints: min,
            maxStakePoints: max,
            paidQuickPrices: prices.filter((value) => value !== null),
          }),
        );
      }}
    >
      <div className="grid items-start gap-3 lg:gap-4 xl:grid-cols-2">
        <div className="grid gap-3 lg:gap-4">
          <section className={CARD}>
            <div className="flex items-center justify-between gap-4">
              <div className="min-w-0">
                <h2 className={TITLE}>Parties payantes</h2>
                <p id="paid-open-text" className={HINT}>
                  {open && ready
                    ? "Ouvertes. Un joueur peut fixer un prix d’entrée."
                    : "Fermées. Aucun joueur ne peut payer une entrée."}
                </p>
              </div>
              <Switch
                aria-label="Ouvrir les parties payantes"
                aria-describedby="paid-open-text"
                checked={open && ready}
                disabled={!ready}
                onCheckedChange={setOpen}
                className="ml-7 origin-right scale-[1.625] data-unchecked:bg-[#c9bfe0] data-checked:bg-[#12a35a] data-disabled:opacity-100 lg:scale-[1.875]"
              />
            </div>
            <Note>
              {!valid
                ? "Corrige les cases en rouge d’abord."
                : missing > 0
                  ? `Fais encore ${missing} choix ci-dessous pour pouvoir les ouvrir.`
                  : open !== initial.paidOpen
                    ? `Appuie sur « Enregistrer » pour les ${open ? "ouvrir" : "fermer"}.`
                    : open
                      ? "Tes 2 choix sont faits. Les parties payantes sont ouvertes."
                      : "Tes 2 choix sont faits. Tu peux ouvrir quand tu veux."}
            </Note>
          </section>

          <section className={CARD}>
            <h2 className={TITLE}>Tes 2 choix</h2>
            <div className="mt-2 divide-y-[1.2px] divide-[#efeaf7] [&>div]:py-4 [&>div:first-child]:pt-0 [&>div:last-child]:pb-0">
              <div>
                <Choices
                  label="1. Part gardée par le site"
                  value={part}
                  onChange={setPart}
                  options={[
                    { value: "none", label: "Rien" },
                    { value: "some", label: "Une part" },
                  ]}
                />
                {part === "some" && (
                  <Field
                    label="Part du site"
                    unit="%"
                    text={partText}
                    onChange={setPartText}
                    problem={Number.isNaN(rake) ? "Plus que 0 et moins que 100." : undefined}
                    className="mt-3 max-w-44"
                  />
                )}
                <p className={cn(HINT, "mt-2")}>Prise sur la cagnotte, jamais sur une partie nulle ou annulée.</p>
              </div>
              <div>
                <Choices
                  label="2. Un joueur perd la connexion"
                  value={seconds}
                  onChange={setSeconds}
                  options={[
                    { value: "30", label: "Il a 30 s pour revenir" },
                    { value: "120", label: "Il a 2 min pour revenir" },
                  ]}
                />
                <p className={cn(HINT, "mt-2")}>Après ce temps, c’est comme s’il avait quitté.</p>
              </div>
            </div>
          </section>
        </div>

        <div className="grid gap-3 lg:gap-4">
          <section className={CARD}>
            <h2 className={TITLE}>Limites</h2>
            <div className="mt-2.5 grid grid-cols-2 gap-3 lg:gap-4">
              <Field label="Entrée la plus petite" unit="points" text={minText} onChange={setMinText} problem={limitProblem(min)} />
              <Field label="Entrée la plus grande" unit="points" text={maxText} onChange={setMaxText} problem={maxProblem} />
            </div>
            {price && max && Number.isSafeInteger(max * price.minor) ? (
              <Note>
                {count(max)} points font {wide(formatMoney(max * price.minor, price.currency))} pour un seul joueur, au prix d’achat.
              </Note>
            ) : null}
          </section>

          <section className={CARD}>
            <h2 className={TITLE}>Choix rapides</h2>
            <p className={HINT}>Les prix proposés au créateur, avec « Gratuit » et « Autre ».</p>
            <div className="mt-3 grid grid-cols-3 gap-3 lg:gap-4">
              {QUICK.map((label, index) => (
                <Field
                  key={label}
                  tight
                  label={label}
                  unit="points"
                  text={quick[index]}
                  onChange={(text) => setQuick(quick.map((old, i) => (i === index ? text : old)))}
                  problem={priceProblem(prices[index])}
                />
              ))}
            </div>
          </section>

          <section className={CARD}>
            <h2 className={TITLE}>Tout fermer d’un coup</h2>
            <p className={HINT}>
              Si tu fermes, les tables en attente rendent les points. Les parties commencées vont au bout.
            </p>
          </section>
        </div>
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
