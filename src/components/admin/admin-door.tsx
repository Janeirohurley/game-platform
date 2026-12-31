"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import { useRouter } from "next/navigation";

import { QrPicture } from "@/components/agents/agent-client";
import { Dark, MAUVE, Problem, TextField, Warning, YELLOW } from "@/components/agents/agent-shared";
import AuthShell from "@/components/auth/auth-shell";
import { confirmAdminCodeAction, enterAdminAction, startAdminCodeAction } from "@/lib/admin/app-code-actions";

type Setup = { setup: string; letters: string; uri: string };

const DIGITS = "h-[64px] text-center font-(family-name:--font-lilita) text-[34px] tracking-[0.16em] lg:h-[72px] lg:text-[40px]";

/** The digits of the phone; before that, how to put them in the phone. */
export function AdminDoor({ known }: { known: boolean }) {
  const router = useRouter();
  const goIn = () => router.push("/admin");
  // What it was when the page opened: the page behind refreshes once the code is kept.
  const [step, setStep] = useState<"enter" | "lost" | "start">(known ? "enter" : "start");
  const [setup, setSetup] = useState<Setup | null>(null);
  const [paper, setPaper] = useState<string | null>(null);
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  async function send<Value>(action: () => Promise<{ ok: true; value: Value } | { ok: false; message: string }>, onDone: (value: Value) => void) {
    setBusy(true);
    setProblem(null);
    const result = await action().catch(() => null);
    setBusy(false);
    setTyped("");
    if (result?.ok) onDone(result.value);
    else setProblem(result?.message ?? "Pas de réseau. Réessaie.");
  }
  const submit = (work: () => void) => (event: FormEvent) => {
    event.preventDefault();
    work();
  };
  const digits = (
    <TextField
      id="admin-digits"
      label="Les 6 chiffres sur ton téléphone"
      inputMode="numeric"
      autoComplete="one-time-code"
      maxLength={7}
      value={typed}
      onChange={(event) => setTyped(event.target.value.replace(/[^\d ]/g, ""))}
      className={DIGITS}
    />
  );
  const six = typed.replace(/\s/g, "").length === 6;

  if (paper) {
    return (
      <Shell heading="Écris ce code sur papier">
        <p className="leading-snug text-[#6b6380]">C’est ton code de secours. Il sert une fois, si tu perds ton téléphone.</p>
        <Dark className="text-[min(23px,5.6vw)] whitespace-nowrap lg:text-[26px]">{paper}</Dark>
        <Warning red>On ne le montre plus après. Sans ton téléphone et sans ce code, tu ne peux plus entrer dans l’administration.</Warning>
        <button type="button" onClick={goIn} className={YELLOW}>
          Je l’ai écrit
        </button>
      </Shell>
    );
  }

  if (setup) {
    return (
      <Shell heading="Ajoute le code dans ton téléphone">
        <ol className="list-decimal space-y-1.5 pl-5 leading-snug text-[#6b6380]">
          <li>Installe Google Authenticator, ou une autre appli de ce genre.</li>
          <li>Dans l’appli, appuie sur + et scanne ce QR code.</li>
          <li>Écris ici les 6 chiffres qu’elle montre.</li>
        </ol>
        <QrPicture text={setup.uri} label="QR code pour l’appli de codes" />
        <details className="mt-3 text-[15px] text-[#6b6380]">
          <summary className="cursor-pointer font-semibold text-[#5b3fd0]">Tu ne peux pas scanner ?</summary>
          <p className="mt-1.5">
            L’appli est sur ce téléphone ?{" "}
            <a href={setup.uri} className="font-semibold text-[#5b3fd0] underline underline-offset-4">
              Ouvre-la ici
            </a>
            .
          </p>
          <p className="mt-1.5">Sinon, choisis « Saisir une clé » dans l’appli, puis écris :</p>
          <p className="mt-1 font-mono text-[15px] font-bold break-words text-[#14102b] select-all">{setup.letters}</p>
        </details>
        <form onSubmit={submit(() => void send(() => confirmAdminCodeAction(setup.setup, typed), ({ recovery }) => setPaper(recovery)))}>
          {digits}
          <Problem>{problem}</Problem>
          <button type="submit" disabled={!six || busy} className={YELLOW}>
            {busy ? "Un instant…" : "Continuer"}
          </button>
        </form>
      </Shell>
    );
  }

  if (step === "start") {
    return (
      <Shell heading="Protège l’administration">
        <p className="leading-snug text-[#6b6380]">
          Il faut maintenant un code de ton téléphone pour entrer. Quelqu’un qui a ton mot de passe ne pourra pas entrer sans lui.
        </p>
        <Problem>{problem}</Problem>
        <button type="button" disabled={busy} onClick={() => void send(() => startAdminCodeAction(), setSetup)} className={YELLOW}>
          {busy ? "Un instant…" : "Commencer"}
        </button>
      </Shell>
    );
  }

  if (step === "lost") {
    return (
      <Shell heading="Téléphone perdu ou changé">
        <p className="leading-snug text-[#6b6380]">Écris ton code de secours. Tu ajouteras ensuite ton nouveau téléphone.</p>
        <form onSubmit={submit(() => void send(() => startAdminCodeAction(typed), setSetup))}>
          <TextField id="admin-paper" label="Ton code de secours" placeholder="ABCD-EFGH-IJKL-MNOP" maxLength={24} spellCheck={false} value={typed} onChange={(event) => setTyped(event.target.value.toUpperCase())} />
          <Problem>{problem}</Problem>
          <button type="submit" disabled={typed.replace(/[\s-]/g, "").length !== 16 || busy} className={YELLOW}>
            {busy ? "Un instant…" : "Continuer"}
          </button>
        </form>
        <Other onClick={() => move("enter")}>J’ai mon téléphone</Other>
      </Shell>
    );
  }

  return (
    <Shell heading="Entrer dans l’administration">
      <form onSubmit={submit(() => void send(() => enterAdminAction(typed), goIn))}>
        {digits}
        <Problem>{problem}</Problem>
        <button type="submit" disabled={!six || busy} className={YELLOW}>
          {busy ? "Un instant…" : "Entrer"}
        </button>
      </form>
      <Other onClick={() => move("lost")}>Téléphone perdu ou changé</Other>
    </Shell>
  );

  function move(to: "enter" | "lost") {
    setStep(to);
    setTyped("");
    setProblem(null);
  }
}

const Shell = ({ heading, children }: { heading: string; children: ReactNode }) => (
  <AuthShell visual="violet" compact heading={heading} phrase="La table est bien gardée." backHref="/games" backLabel="Retour aux jeux">
    {children}
  </AuthShell>
);

const Other = ({ onClick, children }: { onClick: () => void; children: string }) => (
  <button type="button" onClick={onClick} className={MAUVE}>
    {children}
  </button>
);
