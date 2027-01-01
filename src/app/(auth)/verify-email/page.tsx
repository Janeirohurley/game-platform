"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";

import AuthShell, { AuthLoading } from "@/components/auth/auth-shell";
import { LINK, PRIMARY } from "@/components/auth/form-parts";
import { MailSent, OTHER_MAIL } from "@/components/auth/mail-sent";
import { authClient } from "@/lib/auth-client";
import { answered } from "@/lib/auth/errors";
import { sanitizeCallbackUrl, withRedirect } from "@/lib/validation/redirect";
import { verifyEmailSchema } from "@/lib/validation/auth";

export default function VerifyEmailPage() {
  return (
    <Suspense fallback={<AuthLoading />}>
      <VerifyEmailContent />
    </Suspense>
  );
}

/** Where the sign-up with a password leads, right after its mail has left. */
function VerifyEmailContent() {
  const searchParams = useSearchParams();
  const email = verifyEmailSchema.safeParse({ email: searchParams.get("email") }).data?.email;
  const redirectTo = sanitizeCallbackUrl(searchParams.get("redirect"));
  const signIn = withRedirect("/sign-in", redirectTo);
  const signUp = withRedirect("/sign-up", redirectTo);

  return (
    <AuthShell
      mail={email !== undefined}
      visual="orange"
      heading="Vérifie ton e-mail."
      phrase="Encore une étape avant de jouer."
      backHref={signIn}
      backLabel="Retour à la connexion"
    >
      {email !== undefined ? (
        <MailSent
          kind="verify"
          email={email}
          resend={() => answered(authClient.sendVerificationEmail({ email, callbackURL: redirectTo }))}
          next={{ href: signIn, label: "Continuer vers la connexion" }}
          other={
            <Link href={signUp} className={OTHER_MAIL}>
              Recommencer l’inscription
            </Link>
          }
        />
      ) : (
        // Opened by hand, without the address: no mail can be sent again.
        <>
          <p className="mb-5 leading-snug text-[#6b6380]">
            On a envoyé un lien de vérification à ton adresse e-mail. Clique dessus pour activer ton compte.
          </p>
          <Link href={signIn} className={PRIMARY}>
            Continuer vers la connexion
          </Link>
          <p className="mt-5 text-center text-[15px] text-balance text-[#6b6380]">
            Rien reçu ? Regarde dans tes spams, ou{" "}
            <Link href={signUp} className={LINK}>
              recommence l’inscription
            </Link>
            .
          </p>
        </>
      )}
    </AuthShell>
  );
}
