"use client";

import Link from "next/link";
import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { LockPasswordIcon, Mail01Icon } from "@hugeicons/core-free-icons";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";

import { DisabledAlert } from "@/components/auth/disabled-alert";
import AuthShell, { AuthLoading } from "@/components/auth/auth-shell";
import {
  Field,
  LINK,
  MethodTabs,
  Notice,
  OtherWay,
  SubmitButton,
  type AuthMethod,
} from "@/components/auth/form-parts";
import { MailHead } from "@/components/auth/mail-sent";
import MagicLinkForm, { type LinkState } from "@/components/auth/magic-link-form";
import { authClient } from "@/lib/auth-client";
import { answered, describeAuthError, isDeadLink, type AuthErrorLike } from "@/lib/auth/errors";
import {
  callbackWithRedirect,
  sanitizeCallbackUrl,
  withRedirect,
} from "@/lib/validation/redirect";
import { signInSchema, type SignInInput } from "@/lib/validation/auth";

export default function SignInPage() {
  return (
    <Suspense fallback={<AuthLoading />}>
      <SignInContent />
    </Suspense>
  );
}

function SignInContent() {
  const searchParams = useSearchParams();

  /*
   * Internal return path, when the visitor came from an auth-required
   * popup ("Procéder à la connexion"), a protected page or a game page.
   * Validated centrally — an open redirect is never acceptable.
   */
  const redirectTo = sanitizeCallbackUrl(searchParams.get("redirect"));

  // A magic-link verification failure bounces back here with ?error=CODE.
  const errorCode = searchParams.get("error");
  const deadLink = isDeadLink(errorCode);

  const [method, setMethod] = useState<AuthMethod>("magic");
  const [sent, setSent] = useState<LinkState>(null);
  const [told, setTold] = useState(false);

  return (
    <AuthShell
      visual="cyan"
      mail={sent !== null || deadLink}
      heading="Bon retour."
      description="Connecte-toi pour retrouver les joueurs, rejoindre des parties et continuer à jouer."
      phrase={
        sent === "sent"
          ? "Le dé roule en t’attendant."
          : sent || deadLink
            ? "On relance le dé."
            : "Trouve quelqu’un. Choisis un jeu. Joue."
      }
    >
      {errorCode === "BANNED_USER" && !told && (
        <DisabledAlert until={searchParams.get("until")} onClose={() => setTold(true)} />
      )}
      {errorCode && !sent && (
        <div className="mb-5">
          {deadLink ? (
            <MailHead old title="Ce lien ne marche plus">
              {describeAuthError({ code: errorCode })}
            </MailHead>
          ) : (
            <Notice kind="error">{describeAuthError({ code: errorCode, until: searchParams.get("until") })}</Notice>
          )}
        </div>
      )}

      {!sent && (
        <MethodTabs
          label="Méthode de connexion"
          method={method}
          onChange={setMethod}
        />
      )}

      {method === "magic" ? (
        <div id="panel-magic" role="tabpanel" aria-labelledby="tab-magic">
          <MagicLinkForm
            mode="sign-in"
            // A link opened by an unknown address creates an account without
            // a name. That page lets the accounts which have one through.
            callbackURL={callbackWithRedirect("/choose-username", redirectTo)}
            errorCallbackURL={callbackWithRedirect("/sign-in", redirectTo)}
            submitLabel={deadLink ? "Recevoir un nouveau lien" : undefined}
            onSentChange={setSent}
          />
        </div>
      ) : (
        <div id="panel-password" role="tabpanel" aria-labelledby="tab-password">
          <PasswordSignIn redirectTo={redirectTo} />
        </div>
      )}

      {!sent && (
        <OtherWay question="Pas encore de compte ?" href={withRedirect("/sign-up", redirectTo)}>
          Créer un compte
        </OtherWay>
      )}
    </AuthShell>
  );
}

function PasswordSignIn({ redirectTo }: { redirectTo: string }) {
  const router = useRouter();

  const {
    register,
    handleSubmit,
    getValues,
    setError,
    clearErrors,
    formState: { errors, isSubmitting },
  } = useForm<SignInInput>({
    resolver: zodResolver(signInSchema),
    defaultValues: { email: "", password: "", rememberMe: false },
    mode: "onSubmit",
  });

  const [disabled, setDisabled] = useState<AuthErrorLike | null>(null);

  const enter = (data: SignInInput, callbackURL?: string) =>
    authClient.signIn.email({
      email: data.email,
      password: data.password,
      rememberMe: data.rememberMe,
      callbackURL,
    });

  /** The padlock was pressed: the same door. Without an address, the page stays while the ice falls. */
  async function isOpen() {
    const { error } = await enter(getValues());
    if (error && error.code !== "BANNED_USER") throw new Error(error.status === 429 ? "Attends une minute" : "Réessaie dans un moment");
    if (error) setDisabled(error);
    return !error;
  }

  async function onSubmit(data: SignInInput) {
    clearErrors("root.server");
    const { error } = await answered(enter(data, redirectTo));

    if (error) {
      if (error.code === "BANNED_USER") setDisabled(error);
      setError("root.server", {
        type: "server",
        message: describeAuthError(error),
      });

      return;
    }

    router.push(redirectTo);
  }

  return (
    <form className="space-y-4" onSubmit={handleSubmit(onSubmit)} noValidate>
      {disabled && (
        <DisabledAlert
          until={disabled.until}
          reason={disabled.reason}
          check={isOpen}
          onFree={() => router.push(redirectTo)}
          onClose={() => setDisabled(null)}
        />
      )}
      <Field
        id="email"
        label="Adresse e-mail"
        icon={Mail01Icon}
        type="email"
        autoComplete="email"
        placeholder="toi@exemple.com"
        disabled={isSubmitting}
        error={errors.email?.message}
        registration={register("email")}
      />

      <Field
        id="password"
        label="Mot de passe"
        icon={LockPasswordIcon}
        type="password"
        autoComplete="current-password"
        placeholder="Ton mot de passe"
        disabled={isSubmitting}
        error={errors.password?.message}
        registration={register("password")}
        aside={
          <Link href="/forgot-password" className={`${LINK} text-sm`}>
            Mot de passe oublié ?
          </Link>
        }
      />

      <label className="flex cursor-pointer items-center gap-2.5 text-[15px] text-[#6b6380]">
        <input
          type="checkbox"
          disabled={isSubmitting}
          className="size-5 accent-[#5b3fd0] focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-[#5b3fd0]"
          {...register("rememberMe")}
        />
        Rester connecté
      </label>

      {errors.root?.server && (
        <Notice kind="error">{errors.root.server.message}</Notice>
      )}

      <SubmitButton busy={isSubmitting} busyLabel="Connexion...">
        Se connecter
      </SubmitButton>
    </form>
  );
}
