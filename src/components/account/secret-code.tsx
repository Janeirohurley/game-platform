"use client";

import { useEffect, useState, type ComponentProps, type FormEvent } from "react";
import Link from "next/link";

import { MAUVE, Problem, TextField, Warning, YELLOW } from "@/components/agents/agent-shared";
import { FrameCard } from "@/components/game-frame/frame-card";
import { chooseSecretCodeAction, hasSecretCodeAction } from "@/lib/account/secret-code-actions";
import { cn } from "cn";

const NO_NETWORK = "Pas de réseau. Vérifie ta connexion, puis réessaie.";

/** Six hidden digits. Not a password field: the browser must not offer to keep them. */
export function CodeField({ value, onChange, ...props }: { id: string; label: string; value: string; onChange: (digits: string) => void } & Pick<ComponentProps<"input">, "autoFocus">) {
  return (
    <TextField
      {...props}
      inputMode="numeric"
      maxLength={6}
      spellCheck={false}
      value={value}
      onChange={(event) => onChange(event.target.value.replace(/\D/g, ""))}
      className="h-[64px] text-center font-(family-name:--font-lilita) text-[34px] tracking-[0.2em] [-webkit-text-security:disc] lg:h-[72px] lg:text-[40px]"
    />
  );
}

/** Chosen twice, so that a slip of the finger does not lock its owner out. */
export function NewCodeForm({ old, link, onDone }: { old?: string; link?: string; onDone: (code: string) => void }) {
  const [code, setCode] = useState("");
  const [again, setAgain] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  async function choose(event: FormEvent) {
    event.preventDefault();
    if (code !== again) return setProblem("Les deux codes ne sont pas pareils.");
    setBusy(true);
    setProblem(null);
    const result = await chooseSecretCodeAction({ code, old, link }).catch(() => null);
    setBusy(false);
    if (result?.ok) onDone(code);
    else setProblem(result?.message ?? NO_NETWORK);
  }

  return (
    <form onSubmit={choose} className="text-left">
      <CodeField id="new-code" label="Choisis 6 chiffres" value={code} onChange={setCode} />
      <CodeField id="new-code-again" label="Encore une fois" value={again} onChange={setAgain} />
      <Warning>Ne le dis à personne, même pas à un agent ou au système.</Warning>
      <Problem>{problem}</Problem>
      <button type="submit" disabled={code.length !== 6 || again.length !== 6 || busy} className={YELLOW}>
        {busy ? "Un instant…" : "Garder ce code"}
      </button>
    </form>
  );
}

/**
 * The last question before points leave an account. The first time, the code
 * is chosen here. It stays open on a refusal, which it shows.
 */
export function SecretCodeCard({
  what,
  pending,
  problem,
  onCode,
  onClose,
}: {
  /** « Envoyer 500 points à Kevin » */
  what: string;
  pending: boolean;
  problem: string | null;
  onCode: (code: string) => void;
  onClose: () => void;
}) {
  /** Undefined while we look, null when nobody can tell. */
  const [exists, setExists] = useState<boolean | null>();
  const [code, setCode] = useState("");

  useEffect(() => {
    let current = true;
    hasSecretCodeAction()
      .catch(() => null)
      .then((found) => current && setExists(found));
    return () => {
      current = false;
    };
  }, []);

  return (
    <FrameCard title={exists === false ? "Choisis ton code secret" : "Ton code secret"} onClose={pending ? undefined : onClose}>
      <p className="font-semibold text-[#14102b]">{what}</p>
      {exists === undefined && <p role="status" className="py-6">Un instant…</p>}
      {exists === null && <Problem>{NO_NETWORK}</Problem>}
      {exists === false && (
        <>
          <p className="mt-2 text-[15px] leading-5">On te le demandera chaque fois que des points partent de ton compte.</p>
          <NewCodeForm
            onDone={(chosen) => {
              setExists(true);
              setCode(chosen);
              onCode(chosen);
            }}
          />
        </>
      )}
      {exists && (
        <form
          className="text-left"
          onSubmit={(event) => {
            event.preventDefault();
            onCode(code);
            setCode("");
          }}
        >
          <CodeField id="secret-code" label="Tape tes 6 chiffres" autoFocus value={code} onChange={setCode} />
          <Problem>{problem}</Problem>
          <button type="submit" disabled={code.length !== 6 || pending} className={YELLOW}>
            {pending ? "Un instant…" : "Confirmer"}
          </button>
          <p className="mt-4 text-center">
            <Link href="/code-secret" className="text-[15px] font-semibold text-[#5b3fd0] underline underline-offset-4">
              Code oublié ?
            </Link>
          </p>
        </form>
      )}
      <button type="button" disabled={pending} onClick={onClose} className={cn(MAUVE, "mt-3")}>
        Annuler
      </button>
    </FrameCard>
  );
}
