"use client";

/** The pieces of the windows: the frame, the fields and the two buttons. */
import { createContext, useContext, useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import { useRouter } from "next/navigation";

import type { LiveStake } from "@/lib/admin/dossier-queries";
import { cn } from "cn";
import { AdminIcon, type AdminIconName } from "../icons";
import { ModalFrame, type ActionResult } from "../modal";
import s from "./dossier.module.css";

/** What the windows know of the account. The server checks everything again. */
export interface FileInfo {
  id: string;
  name: string;
  path: string;
  publicHref: string | null;
  journalHref: string;
  isMe: boolean;
  isBot: boolean;
  isAdmin: boolean;
  erased: boolean;
  excluded: boolean;
  disabled: boolean;
  leaving: boolean;
  frozen: boolean;
  balance: number;
  /** Devices signed in now. */
  devices: number;
  live: LiveStake[];
  waiting: { id: string; points: number; money: string; approved: boolean; at: Date }[];
}

interface Desk {
  file: FileInfo;
  close: () => void;
  tell: (text: string) => void;
}
export const DeskContext = createContext<Desk | null>(null);
export const useDesk = () => useContext(DeskContext)!;

/** Runs the action of a window once. Done: the window closes and the page is read again. */
export function useSend() {
  const { close, tell } = useDesk();
  const router = useRouter();
  const running = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function send(action: () => Promise<ActionResult>, done?: string) {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    setError(null);
    try {
      const result = await action();
      if (result.ok) {
        close();
        tell(done ?? result.message);
      } else setError(result.message);
      // A refusal often means that the page is old.
      router.refresh();
    } catch {
      setError("Ça n’a pas marché. Réessaie.");
    } finally {
      running.current = false;
      setBusy(false);
    }
  }
  return { busy, error, send };
}

/** Reads what a window needs. Undefined: still reading; null: nothing, or an error. */
export function useRead<Value>(read: () => Promise<Value>): Value | null | undefined {
  const [value, setValue] = useState<Value | null>();
  const first = useRef(read);
  useEffect(() => {
    let gone = false;
    first.current().then(
      (found) => !gone && setValue(found),
      () => !gone && setValue(null),
    );
    return () => {
      gone = true;
    };
  }, []);
  return value;
}

export function Window({ title, lead, wide, children }: { title: string; lead?: ReactNode; wide?: boolean; children?: ReactNode }) {
  const { close } = useDesk();
  const label = useId();
  return (
    <ModalFrame labelledBy={label} onClose={close} className={cn(s.win, wide && s.wide)}>
      <div className={s.in}>
        <header>
          <h2 id={label}>{title}</h2>
          <button type="button" onClick={close} aria-label="Fermer">
            <AdminIcon name="close" />
          </button>
        </header>
        {lead && <p className={s.lead}>{lead}</p>}
        {children}
      </div>
    </ModalFrame>
  );
}

/** Waiting for the server, or nothing came. */
export function Reading({ value }: { value: null | undefined }) {
  return value === null ? (
    <Window title="Ça ne se lit pas" lead="Ferme cette fenêtre et recommence." />
  ) : (
    <Window title="Un instant…" />
  );
}

export function Form({ onSubmit, children }: { onSubmit: () => void; children: ReactNode }) {
  return (
    <form
      onSubmit={(event: FormEvent) => {
        event.preventDefault();
        onSubmit();
      }}
    >
      {children}
    </form>
  );
}

export function Foot({
  label,
  tone = "y",
  ready = true,
  busy,
  error,
  back,
}: {
  label: string;
  tone?: "y" | "r";
  ready?: boolean;
  busy: boolean;
  error: string | null;
  /** The step before, instead of closing. */
  back?: () => void;
}) {
  const { close } = useDesk();
  return (
    <>
      {error && (
        <p role="alert" className={cn(s.tell, s.bad)}>
          {error}
        </p>
      )}
      <div className={s.foot}>
        <button type="button" className={s.btn} onClick={back ?? close}>
          {back ? "Retour" : "Annuler"}
        </button>
        <button type="submit" className={cn(s.btn, s[tone])} disabled={!ready || busy}>
          {busy ? "Un instant…" : label}
        </button>
      </div>
    </>
  );
}

/** A question with its answers side by side. */
export function Pick<Value extends string>({
  label,
  options,
  value,
  onChange,
  wrap,
}: {
  label: string;
  options: readonly (readonly [Value, string])[];
  value: Value | "";
  onChange: (value: Value) => void;
  wrap?: boolean;
}) {
  const name = useId();
  return (
    <fieldset>
      <legend className={s.lab}>{label}</legend>
      <div className={cn(s.pick, wrap && s.wrap)}>
        {options.map(([key, text]) => (
          <label key={key}>
            <input type="radio" name={name} value={key} checked={key === value} onChange={() => onChange(key)} />
            {text}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** One answer with a sentence under it. */
export function Option({
  name,
  checked,
  onChange,
  title,
  best,
  children,
}: {
  name: string;
  checked: boolean;
  onChange: () => void;
  title: string;
  best?: boolean;
  children: ReactNode;
}) {
  return (
    <label className={s.opt}>
      <input type="radio" name={name} checked={checked} onChange={onChange} />
      <b>{title}</b>
      {best && <i className={cn(s.pill, s.green, "not-italic")}>Mon conseil</i>}
      <span>{children}</span>
    </label>
  );
}

export function Why({
  value,
  onChange,
  placeholder,
  label = "Pourquoi ?",
  hint = "Ce texte reste dans le journal. Le joueur le lit aussi.",
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  label?: string;
  hint?: string;
}) {
  return (
    <label className="block">
      <span className={s.lab}>{label}</span>
      <textarea className={s.f} rows={2} maxLength={240} placeholder={placeholder} value={value} onChange={(event) => onChange(event.target.value)} />
      <span className={cn(s.hint, "block")}>{hint}</span>
    </label>
  );
}
/** Three letters at least say something. */
export const said = (text: string) => text.trim().length > 2;

export function Facts({ items }: { items: readonly (readonly [AdminIconName, string] | null)[] }) {
  return (
    <ul className={s.list}>
      {items.map(
        (item) =>
          item && (
            <li key={item[1]}>
              <AdminIcon name={item[0]} className={s.ic} />
              {item[1]}
            </li>
          ),
      )}
    </ul>
  );
}
