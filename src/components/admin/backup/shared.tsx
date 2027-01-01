"use client";

import Link from "next/link";
import { useState, type ComponentProps } from "react";

import { cn } from "cn";
import { FIELD, HINT, LABEL, LINK } from "../ui";

export function Field({ id, label, hint, className, ...input }: { id: string; label: string; hint?: string } & ComponentProps<"input">) {
  return (
    <div className="mt-4">
      <label htmlFor={id} className={LABEL}>
        {label}
      </label>
      <input id={id} autoComplete="off" spellCheck={false} aria-describedby={hint && `${id}-hint`} {...input} className={cn(FIELD, "mt-1.5 h-12", className)} />
      {hint && (
        <p id={`${id}-hint`} className={cn(HINT, "mt-1")}>
          {hint}
        </p>
      )}
    </div>
  );
}

/** Under the secret code: which one it is, and where to choose it. In another tab, this window stays. */
export function CodeHelp() {
  return (
    <p className={cn(HINT, "mt-2")}>
      Les 6 chiffres qui protègent tes points, pas ceux de l’appli du téléphone.{" "}
      <Link href="/code-secret" target="_blank" className={LINK}>
        Choisir mon code secret
      </Link>
    </p>
  );
}

export function Problem({ children }: { children: string | null | undefined }) {
  return children ? (
    <p role="alert" className="mt-4 rounded-xl bg-[#fde8e5] px-3.5 py-2.5 text-[15px] leading-5 font-semibold text-[#a92318]">
      {children}
    </p>
  ) : null;
}

/** For the steps inside a window: no message on the page, only the answer. */
export function useStep() {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  async function ask<Answer extends { ok: boolean; message: string }>(action: () => Promise<Answer>): Promise<Extract<Answer, { ok: true }> | null> {
    setBusy(true);
    setProblem(null);
    const answer = await action().catch(() => null);
    setBusy(false);
    if (answer?.ok) return answer as Extract<Answer, { ok: true }>;
    setProblem(answer?.message ?? "Pas de réseau. Réessaie.");
    return null;
  }
  return { busy, problem, ask };
}
