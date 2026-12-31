"use client";

import Link from "next/link";
import { useState } from "react";

import { MAUVE, YELLOW } from "@/components/agents/agent-shared";
import AuthShell from "@/components/auth/auth-shell";
import { Notice } from "@/components/auth/form-parts";
import { forgotSecretCodeAction } from "@/lib/account/secret-code-actions";
import { CodeField, NewCodeForm } from "./secret-code";

/** Choose the code, change it with the old one, or replace a forgotten one with the link of the mail. */
export function SecretCodeSettings({ exists, link, back }: { exists: boolean; link?: string; back: string }) {
  // What it was when the page opened: choosing refreshes the page behind.
  const [first] = useState(!exists);
  const [old, setOld] = useState("");
  const [kept, setKept] = useState("");
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ kind: "ok" | "error"; text: string } | null>(null);

  async function forgot() {
    setBusy(true);
    const result = await forgotSecretCodeAction().catch(() => null);
    setNote(
      result?.ok
        ? { kind: "ok", text: "Un mail est parti. Ouvre son lien sur cet appareil : il marche pendant 1 heure." }
        : { kind: "error", text: result?.message ?? "Pas de réseau. Réessaie." },
    );
    setBusy(false);
  }

  const heading = done ? "C’est fait" : first ? "Choisis ton code secret" : "Changer ton code secret";
  return (
    <AuthShell visual="violet" heading={heading} phrase="Tes points restent à toi." backHref={back} backLabel="Revenir">
      {done ? (
        <>
          <Notice kind="ok">Ton code secret est gardé. On te le demandera chaque fois que des points partent de ton compte.</Notice>
          <Link href={back} className={YELLOW}>
            Revenir à mes points
          </Link>
        </>
      ) : first || link || kept ? (
        <>
          <p className="leading-snug text-[#6b6380]">
            {first ? "On te le demandera chaque fois que des points partent de ton compte." : "Il remplace l’ancien tout de suite."}
          </p>
          <NewCodeForm old={kept || undefined} link={link} onDone={() => setDone(true)} />
          {kept && (
            <button type="button" onClick={() => setKept("")} className={MAUVE}>
              Retaper l’ancien code
            </button>
          )}
        </>
      ) : (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            setKept(old);
            setOld("");
          }}
        >
          <CodeField id="old-code" label="Ton code de maintenant" value={old} onChange={setOld} />
          <button type="submit" disabled={old.length !== 6} className={YELLOW}>
            Continuer
          </button>
          <button type="button" disabled={busy} onClick={() => void forgot()} className={MAUVE}>
            {busy ? "Un instant…" : "Je l’ai oublié : recevoir un mail"}
          </button>
          <div className="mt-4">{note && <Notice kind={note.kind}>{note.text}</Notice>}</div>
        </form>
      )}
    </AuthShell>
  );
}
