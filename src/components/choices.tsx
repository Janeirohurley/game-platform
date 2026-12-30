"use client";

import { useId, type ReactNode } from "react";

import type { ChoiceValue } from "@/lib/games/registry";
import { cn } from "cn";

export const INK_FOCUS =
  "outline-[#5b3fd0] has-focus-visible:outline-3 has-focus-visible:outline-offset-2";

function Group({
  label,
  note,
  children,
}: {
  label: string;
  note?: string;
  children: ReactNode;
}) {
  return (
    <fieldset className="min-w-0">
      <legend className="mb-2 font-semibold">{label}</legend>
      {children}
      {note && <p className="mt-2 text-sm text-[#6b6380]">{note}</p>}
    </fieldset>
  );
}

/** A question and its answers, as buttons: never the list of the browser. */
export function Choices({
  label,
  note,
  values,
  value,
  disabled = false,
  tight = false,
  onChange,
}: {
  label: string;
  note?: string;
  values: readonly {
    value: ChoiceValue;
    label?: string;
    /** A few words under the answer. */
    hint?: string;
    disabled?: boolean;
  }[];
  value: ChoiceValue;
  /** Shows the answer without letting it change. */
  disabled?: boolean;
  /** Short answers that should hold on one line of a phone. */
  tight?: boolean;
  onChange: (value: ChoiceValue) => void;
}) {
  const name = useId();
  const words = values.some((choice) => choice.label);
  // Long rows of numbers are cut in two equal ones.
  const columns =
    values.length > 7 ? Math.ceil(values.length / 2) : values.length;

  return (
    <Group label={label} note={note}>
      <div
        className={cn(tight ? "gap-1.5 sm:gap-2" : "gap-2", words ? "flex flex-wrap" : "grid")}
        style={
          words
            ? undefined
            : { gridTemplateColumns: `repeat(${columns}, minmax(0, 76px))` }
        }
      >
        {values.map((choice) => (
          <label
            key={choice.value}
            className={cn(
              "relative flex h-11 items-center justify-center rounded-xl border-2 border-[#d8d2e6] bg-white font-semibold transition-colors motion-reduce:transition-none",
              "has-checked:border-[#b87c00] has-checked:bg-[#ffd54a]",
              disabled || choice.disabled
                ? "not-has-checked:opacity-45"
                : "cursor-pointer hover:border-[#a79fc9]",
              INK_FOCUS,
              choice.hint &&
                "h-[52px] min-w-0 flex-1 flex-col px-1 text-center text-[15px] leading-tight",
              words && !choice.hint && (tight ? "grow px-2 text-[14.5px] sm:px-3 sm:text-base" : "grow px-3"),
            )}
          >
            <input
              type="radio"
              name={name}
              checked={choice.value === value}
              disabled={disabled || choice.disabled}
              onChange={() => onChange(choice.value)}
              className="absolute inset-0 cursor-[inherit] opacity-0"
            />
            {choice.label ?? choice.value}
            {choice.hint && (
              <small className="text-[12.5px] whitespace-nowrap text-[#5f5778]">
                {choice.hint}
              </small>
            )}
          </label>
        ))}
      </div>
    </Group>
  );
}
