"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";

import AuthShell, { AuthLoading } from "@/components/auth/auth-shell";
import {
  FieldError,
  LINK,
  Notice,
  PRIMARY,
  SECONDARY,
} from "@/components/auth/form-parts";
import { authClient } from "@/lib/auth-client";
import { describeAuthError } from "@/lib/auth/errors";
import { sanitizeCallbackUrl, withRedirect } from "@/lib/validation/redirect";
import {
  verifyEmailSchema,
  type VerifyEmailInput,
} from "@/lib/validation/auth";

export default function VerifyEmailPage() {
  return (
    <Suspense fallback={<AuthLoading />}>
      <VerifyEmailContent />
    </Suspense>
  );
}

function VerifyEmailContent() {
  const searchParams = useSearchParams();
  const emailFromUrl = searchParams.get("email") ?? "";
  const redirectTo = sanitizeCallbackUrl(searchParams.get("redirect"));
  const signIn = withRedirect("/sign-in", redirectTo);
  const [resent, setResent] = useState(false);

  const {
    handleSubmit,
    setError,
    clearErrors,
    formState: { errors, isSubmitting },
  } = useForm<VerifyEmailInput>({
    resolver: zodResolver(verifyEmailSchema),
    defaultValues: { email: emailFromUrl },
  });

  async function onSubmit(data: VerifyEmailInput) {
    clearErrors("root.server");
    setResent(false);

    const { error } = await authClient.sendVerificationEmail({
      email: data.email,
      callbackURL: redirectTo,
    });

    if (error) {
      setError("root.server", {
        type: "server",
        message: describeAuthError(error),
      });

      return;
    }

    setResent(true);
  }

  return (
    <AuthShell
      visual="orange"
      heading="Vérifie ton e-mail."
      phrase="Encore une étape avant de jouer."
      backHref={signIn}
      backLabel="Retour à la connexion"
    >
      <p className="leading-snug text-[#6b6380]">
        On a envoyé un lien de vérification à{" "}
        <strong className="wrap-anywhere text-[#14102b]">
          {emailFromUrl || "ton adresse e-mail"}
        </strong>
        . Clique dessus pour activer ton compte.
      </p>

      <form
        onSubmit={handleSubmit(onSubmit)}
        noValidate
        className="mt-5 space-y-4"
      >
        {resent && (
          <Notice kind="ok">L’e-mail de vérification est reparti.</Notice>
        )}
        {errors.root?.server && (
          <Notice kind="error">{errors.root.server.message}</Notice>
        )}

        <Link href={signIn} className={PRIMARY}>
          Continuer vers la connexion
        </Link>

        <button
          type="submit"
          disabled={isSubmitting || !emailFromUrl}
          aria-busy={isSubmitting}
          className={SECONDARY}
        >
          {isSubmitting ? "Envoi en cours..." : "Renvoyer l’e-mail"}
        </button>
        {errors.email && <FieldError>{errors.email.message}</FieldError>}
      </form>

      <p className="mt-5 text-center text-[15px] text-balance text-[#6b6380]">
        {emailFromUrl ? (
          "Rien reçu ? Regarde dans tes spams, ou renvoie l’e-mail."
        ) : (
          <>
            Rien reçu ? Regarde dans tes spams, ou{" "}
            <Link href={withRedirect("/sign-up", redirectTo)} className={LINK}>
              recommence l’inscription
            </Link>
            .
          </>
        )}
      </p>
    </AuthShell>
  );
}
