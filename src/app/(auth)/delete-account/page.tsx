"use client";

import Link from "next/link";
import { Suspense, useState, type FormEvent } from "react";
import { useSearchParams } from "next/navigation";

import AuthShell, { AuthLoading } from "@/components/auth/auth-shell";
import { Notice, SECONDARY, SubmitButton } from "@/components/auth/form-parts";
import { confirmDeletionAction } from "@/lib/account/actions";
import { LEGAL } from "@/lib/legal";

export default function DeleteAccountPage() {
  return (
    <Suspense fallback={<AuthLoading />}>
      <DeleteAccountContent />
    </Suspense>
  );
}

/** Behind the link of the mail. A button, because mail programs open links by themselves. */
function DeleteAccountContent() {
  const token = useSearchParams().get("token") ?? "";
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function confirm(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const result = await confirmDeletionAction(token).catch(() => null);
    if (result?.ok) {
      // A full load: this browser may still believe it is signed in.
      window.location.assign("/");
      return;
    }
    setError(result?.message ?? "Ça n’a pas marché. Réessaie dans un moment.");
    setBusy(false);
  }

  return (
    <AuthShell
      visual="orange"
      heading="Supprimer ton compte ?"
      phrase="La table te garde ta place."
    >
      <p className="leading-snug text-[#6b6380]">
        Tu seras déconnecté partout. Ton compte attend ensuite{" "}
        <strong className="text-[#14102b]">{LEGAL.deletionDays} jours</strong>, avec tes points. Reconnecte-toi avant la
        fin pour le garder. Après, c’est définitif.
      </p>
      <form onSubmit={confirm} className="mt-5 space-y-4">
        {error && <Notice kind="error">{error}</Notice>}
        <SubmitButton busy={busy} busyLabel="Un instant...">
          Supprimer mon compte
        </SubmitButton>
        <Link href="/" className={SECONDARY}>
          Garder mon compte
        </Link>
      </form>
    </AuthShell>
  );
}
