"use client";

import { useCallback, useEffect, useId, useState } from "react";

import { Choices } from "@/components/choices";
import {
  isAmount,
  isSplit,
  MAX_STAKE,
  MIN_STAKE,
  ordinal,
  tokens,
  type Stake,
} from "@/lib/games/stake";
import { cn } from "cn";

export interface TokenWallet {
  /** Null until the server answers. */
  balance: number | null;
  error: string | null;
  busy: boolean;
  more: () => void;
}

/** The fictional tokens of the signed-in player. */
export function useTokens(enabled = true): TokenWallet {
  const [balance, setBalance] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async (method: "GET" | "POST") => {
    try {
      const response = await fetch("/api/wallet/tokens", { method });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error?.code);
      setBalance(body.balance);
      setError(null);
    } catch (reason) {
      setError(
        (reason as Error).message === "invalid_state"
          ? "Tu as déjà beaucoup de jetons."
          : "Tes jetons ne répondent pas. Réessaie.",
      );
    }
  }, []);

  useEffect(() => {
    // The answer of the server, not a value to derive.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (enabled) void load("GET");
  }, [enabled, load]);

  return {
    balance,
    error,
    busy,
    more: () => {
      setBusy(true);
      void load("POST").finally(() => setBusy(false));
    },
  };
}

/** What the player has, and free tokens when they want some. */
export function TokenBalance({
  wallet,
  needed = 0,
}: {
  wallet: TokenWallet;
  needed?: number;
}) {
  const { balance, error, busy, more } = wallet;
  const short = balance !== null && balance < needed;

  return (
    <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-2 text-sm">
      <p aria-live="polite" className={cn((short || error) && "font-semibold text-[#a51d12]")}>
        {error ??
          (balance === null
            ? "On compte tes jetons…"
            : short
              ? `Tu as ${tokens(balance)} : pas assez.`
              : `Tu as ${tokens(balance)}.`)}
      </p>
      <button
        type="button"
        disabled={busy}
        onClick={more}
        className="min-h-11 cursor-pointer rounded-xl border-2 border-[#d8d2e6] bg-white px-3 font-semibold text-[#14102b] outline-[#5b3fd0] hover:border-[#a79fc9] focus-visible:outline-3 focus-visible:outline-offset-2 disabled:opacity-50"
      >
        1 000 jetons gratuits
      </button>
    </div>
  );
}

const AMOUNTS = [0, 50, 100, 500];
const SPLITS = [
  { value: "100", label: "Le premier prend tout", places: 1 },
  { value: "70,30", label: "70 / 30", places: 2 },
  { value: "50,30,20", label: "50 / 30 / 20", places: 3 },
];
const INPUT =
  "h-11 w-full rounded-xl border-2 border-[#a79fc9] bg-white px-3 text-base text-[#14102b] outline-[#5b3fd0] focus-visible:outline-3 focus-visible:outline-offset-2 aria-invalid:border-[#c2261a]";

/** How much each one stakes, and who wins what. Only sends what can be played. */
export function StakePicker({
  stake,
  players,
  onChange,
}: {
  stake: Stake;
  players: number;
  onChange: (stake: Stake) => void;
}) {
  const id = useId();
  const { amount, split } = stake;
  /** What is being typed, null when a ready-made answer is chosen. */
  const [ownAmount, setOwnAmount] = useState(
    AMOUNTS.includes(amount) ? null : String(amount),
  );
  const [ownSplit, setOwnSplit] = useState(
    SPLITS.some(({ value }) => value === split.join(",")) ? null : split,
  );

  const parts = Array.from({ length: players }, (_, i) => ownSplit?.[i] ?? 0);
  const total = parts.reduce((sum, part) => sum + part, 0);
  /** Without the zeros at the end, which mean « nothing for them ». */
  const trimmed = (values: number[]) =>
    values.slice(0, values.findLastIndex((part) => part > 0) + 1);

  return (
    <>
      <div>
        <Choices
          label="Mise de chaque joueur"
          note={
            amount > 0
              ? "Des jetons fictifs : ils ne s’achètent pas et ne se retirent pas."
              : undefined
          }
          values={[
            ...AMOUNTS.map((value) => ({
              value,
              label: value === 0 ? "Aucune" : String(value),
            })),
            { value: "own", label: "Autre" },
          ]}
          value={ownAmount === null ? amount : "own"}
          onChange={(value) => {
            if (value === "own") {
              setOwnAmount(String(amount || ""));
              return;
            }
            setOwnAmount(null);
            onChange({ ...stake, amount: Number(value) });
          }}
        />
        {ownAmount !== null && (
          <div className="mt-3">
            <label htmlFor={`${id}-amount`} className="mb-1.5 block text-sm">
              Combien de jetons ? De {MIN_STAKE} à{" "}
              {MAX_STAKE.toLocaleString("fr-FR")}.
            </label>
            <input
              id={`${id}-amount`}
              type="number"
              inputMode="numeric"
              min={MIN_STAKE}
              max={MAX_STAKE}
              value={ownAmount}
              aria-invalid={!isAmount(Number(ownAmount))}
              onChange={({ target }) => {
                setOwnAmount(target.value);
                const next = Number(target.value);
                if (isAmount(next)) onChange({ ...stake, amount: next });
              }}
              className={INPUT}
            />
          </div>
        )}
      </div>

      {amount > 0 && (
        <div>
          <Choices
            label="Qui gagne la mise ?"
            values={[
              ...SPLITS.filter(({ places }) => places <= players),
              { value: "own", label: "Autre partage" },
            ]}
            value={ownSplit === null ? split.join(",") : "own"}
            onChange={(value) => {
              if (value === "own") {
                setOwnSplit(split);
                return;
              }
              setOwnSplit(null);
              onChange({ amount, split: String(value).split(",").map(Number) });
            }}
          />
          {ownSplit !== null && (
            <fieldset className="mt-3">
              <legend className="mb-1.5 text-sm">
                Combien de % pour chaque place ?
              </legend>
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                {parts.map((part, index) => (
                  <label key={index} className="text-sm font-semibold">
                    {ordinal(index + 1)}
                    <input
                      type="number"
                      inputMode="numeric"
                      min={0}
                      max={100}
                      value={part || ""}
                      placeholder="0"
                      aria-invalid={total !== 100}
                      onChange={({ target }) => {
                        const next = parts.map((old, i) =>
                          i === index ? Number(target.value) : old,
                        );
                        setOwnSplit(next);
                        if (isSplit(trimmed(next), players)) {
                          onChange({ amount, split: trimmed(next) });
                        }
                      }}
                      className={INPUT}
                    />
                  </label>
                ))}
              </div>
              <p
                aria-live="polite"
                className={cn(
                  "mt-2 text-sm",
                  !isSplit(trimmed(parts), players) &&
                    "font-semibold text-[#a51d12]",
                )}
              >
                {total !== 100
                  ? `Total : ${total} %. Il faut 100 %.`
                  : isSplit(trimmed(parts), players)
                    ? "Total : 100 %."
                    : "Le premier doit gagner quelque chose."}
              </p>
            </fieldset>
          )}
        </div>
      )}
    </>
  );
}
