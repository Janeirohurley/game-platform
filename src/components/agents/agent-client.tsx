"use client";

import { useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { encodeQR } from "qr";

import type { AgentResult } from "@/lib/agents/actions";

export function Check({ checked, onChange, children }: { checked: boolean; onChange: (checked: boolean) => void; children: ReactNode }) {
  return (
    <label className="mt-2 flex min-h-11 cursor-pointer items-center gap-3 text-[15px] leading-5 font-semibold lg:text-[17px]">
      <input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} className="size-[22px] shrink-0 cursor-pointer accent-[#5b3fd0]" />
      <span>{children}</span>
    </label>
  );
}

const never = () => () => {};

/** A page of this site as a picture, for the camera of the other phone. It opens the page, nothing more. */
export function QrCode({ path, label }: { path: string; label: string }) {
  // The address the visitor uses, so known by the browser only.
  const origin = useSyncExternalStore(never, () => window.location.origin, () => "");
  return <QrPicture text={origin && origin + path} label={label} />;
}

/** Nothing to say yet: an empty square keeps the place. */
export function QrPicture({ text, label }: { text: string; label: string }) {
  const { size, squares } = useMemo(() => {
    const rows = encodeQR(text || " ", "raw", { border: 4 });
    return { size: rows.length, squares: rows.flatMap((row, y) => row.map((dark, x) => (dark ? `M${x} ${y}h1v1h-1z` : ""))).join("") };
  }, [text]);
  return (
    <svg role="img" aria-label={label} viewBox={`0 0 ${size} ${size}`} shapeRendering="crispEdges" className="mx-auto mt-3 block w-full max-w-[260px] rounded-[18px] border-2 border-[#d5cee9] bg-white">
      {text && <path d={squares} fill="#14102b" />}
    </svg>
  );
}

/** One send at a time; the sentence of a refusal stays on the screen. */
export function useSend() {
  const running = useRef(false);
  const [pending, setPending] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  async function send<Value>(action: () => Promise<AgentResult<Value>>, onDone: (value: Value) => void, onRulesUnread?: () => void) {
    if (running.current) return;
    running.current = true;
    setPending(true);
    setProblem(null);
    try {
      const result = await action();
      if (result.ok) onDone(result.value);
      else if (result.rules && onRulesUnread) onRulesUnread();
      else setProblem(result.message);
    } catch {
      setProblem("Pas de réseau. Vérifie ta connexion, puis réessaie.");
    } finally {
      running.current = false;
      setPending(false);
    }
  }

  return { pending, problem, setProblem, send };
}
