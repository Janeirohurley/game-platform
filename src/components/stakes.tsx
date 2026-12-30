"use client";

import { useEffect, useState } from "react";

import { Choices } from "@/components/choices";
import { isSplit, ordinal } from "@/lib/games/stake";
import { cn } from "cn";

export interface PointsWallet {
  /** Null until the server answers. */
  balance: number | null;
  error: string | null;
}

/** The points of the signed-in player. */
export function useBalance(enabled = true): PointsWallet {
  const [wallet, setWallet] = useState<PointsWallet>({ balance: null, error: null });

  useEffect(() => {
    if (!enabled) return;
    let stale = false;
    fetch("/api/wallet/balance", { cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) throw new Error(String(response.status));
        const { balanceMinor } = await response.json();
        if (!stale) setWallet({ balance: balanceMinor, error: null });
      })
      .catch(() => {
        if (!stale) setWallet({ balance: null, error: "Ton solde ne répond pas." });
      });
    return () => {
      stale = true;
    };
  }, [enabled]);

  return wallet;
}

const SPLITS = [
  { value: "100", label: "Le premier prend tout", places: 1 },
  { value: "70,30", label: "70 / 30", places: 2 },
  { value: "50,30,20", label: "50 / 30 / 20", places: 3 },
];
export const INPUT =
  "h-11 w-full rounded-xl border-2 border-[#a79fc9] bg-white px-3 text-base text-[#14102b] outline-[#5b3fd0] focus-visible:outline-3 focus-visible:outline-offset-2 aria-invalid:border-[#c2261a]";

/** Who wins what part of the pot. Only sends what can be played. */
export function SplitPicker({
  label,
  split,
  players,
  oneLoser = false,
  onChange,
}: {
  label: string;
  split: number[];
  players: number;
  /** The last one never wins: a paid match needs it. */
  oneLoser?: boolean;
  onChange: (split: number[]) => void;
}) {
  const places = oneLoser ? players - 1 : players;
  /** What is being typed, null when a ready-made answer is chosen. */
  const [ownSplit, setOwnSplit] = useState(
    SPLITS.some(({ value }) => value === split.join(",")) ? null : split,
  );
  const parts = Array.from({ length: places }, (_, i) => ownSplit?.[i] ?? 0);
  const total = parts.reduce((sum, part) => sum + part, 0);
  /** Without the zeros at the end, which mean « nothing for them ». */
  const trimmed = (values: number[]) =>
    values.slice(0, values.findLastIndex((part) => part > 0) + 1);

  return (
    <div>
      <Choices
        label={label}
        values={[
          ...(oneLoser
            ? SPLITS.map((choice) => ({
                ...choice,
                label: choice.places === 1 ? "Le premier" : choice.label,
                disabled: choice.places > places,
              }))
            : SPLITS.filter((choice) => choice.places <= places)),
          ...(oneLoser && places < 2
            ? []
            : [{ value: "own", label: "Autre partage" }]),
        ]}
        value={ownSplit === null ? split.join(",") : "own"}
        onChange={(value) => {
          if (value === "own") {
            setOwnSplit(split);
            return;
          }
          setOwnSplit(null);
          onChange(String(value).split(",").map(Number));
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
                    if (isSplit(trimmed(next), places)) onChange(trimmed(next));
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
              !isSplit(trimmed(parts), places) && "font-semibold text-[#a51d12]",
            )}
          >
            {total !== 100
              ? `Total : ${total} %. Il faut 100 %.`
              : isSplit(trimmed(parts), places)
                ? "Total : 100 %."
                : "Le premier doit gagner quelque chose."}
          </p>
        </fieldset>
      )}
    </div>
  );
}
