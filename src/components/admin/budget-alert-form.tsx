"use client";

import { useState } from "react";

import { setBudgetAlertAction } from "@/lib/admin/budget-actions";
import { parseInteger } from "@/lib/admin/url-params";
import { cn } from "cn";
import { useAdminAction } from "./modal";
import { BLOCK, BUTTON_MAUVE, count, FIELD, HINT, LABEL, TITLE } from "./ui";

/** When to say « Budget bas ». Empty: no warning before the budget is empty. */
export function BudgetAlertForm({ initial }: { initial: number | null }) {
  const [text, setText] = useState(initial === null ? "" : count(initial));
  const { pending, run } = useAdminAction();
  const alert = text.trim() ? parseInteger(text) : null;
  const invalid = alert !== null && (alert === 0 || !Number.isSafeInteger(alert));

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        if (!invalid) void run(() => setBudgetAlertAction({ alert }));
      }}
      className={cn(BLOCK, "mt-3 px-4 pt-3.5 pb-4 lg:mt-4 lg:px-6 lg:pt-[17px] lg:pb-5")}
    >
      <h2 className={TITLE}>Alerte du budget</h2>
      <label htmlFor="budget-alert" className={cn(LABEL, "mt-2.5")}>
        Me prévenir quand il reste
      </label>
      <div className="mt-2 flex flex-wrap gap-2.5">
        <div className="relative min-w-0 flex-1 basis-52 sm:max-w-80">
          <input
            id="budget-alert"
            inputMode="numeric"
            autoComplete="off"
            value={text}
            placeholder="Pas d’alerte"
            onChange={(event) => setText(event.target.value)}
            aria-invalid={invalid}
            aria-describedby="budget-alert-unit budget-alert-hint"
            className={cn(FIELD, "h-12 pr-20")}
          />
          <span id="budget-alert-unit" className="pointer-events-none absolute inset-y-0 right-4 flex items-center text-[15px] font-semibold text-[#6b6380]">
            points
          </span>
        </div>
        <button type="submit" disabled={invalid || pending} className={cn(BUTTON_MAUVE, "h-12 px-4 text-[15px] max-sm:w-full")}>
          {pending ? "Un instant…" : "Enregistrer l’alerte"}
        </button>
      </div>
      <p id="budget-alert-hint" className={cn(HINT, "mt-1.5", invalid && "font-semibold text-[#a92318]")}>
        {invalid ? "Un nombre entier, plus grand que 0." : "À ce nombre ou au-dessous, « Budget bas » s’affiche dans Compte du site. Vide : pas d’alerte avant 0."}
      </p>
    </form>
  );
}
