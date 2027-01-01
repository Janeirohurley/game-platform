"use client";

import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  LockPasswordIcon,
  Mail01Icon,
  UserIcon,
} from "@hugeicons/core-free-icons";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";

import AuthShell, { AuthLoading } from "@/components/auth/auth-shell";
import {
  Field,
  LegalCheckbox,
  MethodTabs,
  Notice,
  OtherWay,
  SubmitButton,
  type AuthMethod,
} from "@/components/auth/form-parts";
import { InviteCodeField, useInvite } from "@/components/auth/invite-code-field";
import { MailHead } from "@/components/auth/mail-sent";
import MagicLinkForm, { type LinkState } from "@/components/auth/magic-link-form";
import { authClient } from "@/lib/auth-client";
import { answered, describeAuthError, isDeadLink } from "@/lib/auth/errors";
import {
  callbackWithRedirect,
  sanitizeCallbackUrl,
  withRedirect,
} from "@/lib/validation/redirect";
import { signUpSchema, type SignUpInput } from "@/lib/validation/auth";

export default function SignUpPage() {
  return (
    <Suspense fallback={<AuthLoading />}>
      <SignUpContent />
    </Suspense>
  );
}

function SignUpContent() {
  // A magic-link verification failure bounces back here with ?error=CODE.
  const searchParams = useSearchParams();
  const redirectTo = sanitizeCallbackUrl(searchParams.get("redirect"));
  const errorCode = searchParams.get("error");
  const deadLink = isDeadLink(errorCode);

  const [method, setMethod] = useState<AuthMethod>("magic");
  const [sent, setSent] = useState<LinkState>(null);

  return (
    <AuthShell
      visual={sent || deadLink ? "cyan" : "ace"}
      compact
      mail={sent !== null || deadLink}
      heading="Crée ton compte."
      description="Rejoins la communauté, trouve des joueurs et lance des parties en temps réel."
      phrase={
        sent === "sent"
          ? "Le dé roule en t’attendant."
          : sent || deadLink
            ? "On relance le dé."
            : "Trouve des joueurs. Choisis un jeu. Joue."
      }
    >
      {errorCode && !sent && (
        <div className="mb-5">
          {deadLink ? (
            <MailHead old title="Ce lien ne marche plus">
              {describeAuthError({ code: errorCode })}
            </MailHead>
          ) : (
            <Notice kind="error">{describeAuthError({ code: errorCode })}</Notice>
          )}
        </div>
      )}

      {!sent && (
        <MethodTabs
          label="Méthode d’inscription"
          method={method}
          onChange={setMethod}
        />
      )}

      {method === "magic" ? (
        <div id="panel-magic" role="tabpanel" aria-labelledby="tab-magic">
          <MagicLinkForm
            mode="sign-up"
            // Straight to the page asked for, unless the username went to someone else
            // between the request and the click.
            callbackURL={callbackWithRedirect("/choose-username", redirectTo)}
            errorCallbackURL={callbackWithRedirect("/sign-up", redirectTo)}
            submitLabel={deadLink ? "Recevoir un nouveau lien" : undefined}
            onSentChange={setSent}
          />
        </div>
      ) : (
        <div id="panel-password" role="tabpanel" aria-labelledby="tab-password">
          <PasswordSignUp redirectTo={redirectTo} />
        </div>
      )}

      {!sent && (
        <OtherWay question="Déjà un compte ?" href={withRedirect("/sign-in", redirectTo)}>
          Se connecter
        </OtherWay>
      )}
    </AuthShell>
  );
}

function PasswordSignUp({ redirectTo }: { redirectTo: string }) {
  const invite = useInvite();
  const router = useRouter();

  const {
    register,
    handleSubmit,
    setError,
    clearErrors,
    formState: { errors, isSubmitting },
  } = useForm<SignUpInput>({
    resolver: zodResolver(signUpSchema),
    defaultValues: {
      username: "",
      email: "",
      password: "",
      confirmPassword: "",
      acceptedLegal: false,
    },
    mode: "onSubmit",
  });

  async function onSubmit(data: SignUpInput) {
    clearErrors("root.server");
    const friend = await invite.check();
    if (!friend) return;

    // A variable: the client does not know this extra field, the server reads it.
    const account = {
      name: data.username,
      email: data.email,
      password: data.password,
      callbackURL: redirectTo,
      ...friend,
    };
    const { error } = await answered(authClient.signUp.email(account));

    if (error) {
      setError("root.server", {
        type: "server",
        message: describeAuthError(error),
      });

      return;
    }

    router.push(
      `${withRedirect("/verify-email", redirectTo)}&email=${encodeURIComponent(data.email)}`,
    );
  }

  return (
    <form className="space-y-4" onSubmit={handleSubmit(onSubmit)} noValidate>
      <Field
        id="username"
        label="Pseudo"
        icon={UserIcon}
        type="text"
        autoComplete="username"
        placeholder="Choisis un pseudo"
        disabled={isSubmitting}
        error={errors.username?.message}
        registration={register("username")}
      />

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
        autoComplete="new-password"
        placeholder="Choisis un mot de passe"
        hint="8 caractères au moins"
        disabled={isSubmitting}
        error={errors.password?.message}
        registration={register("password")}
      />

      <Field
        id="confirm-password"
        label="Confirme le mot de passe"
        icon={LockPasswordIcon}
        type="password"
        autoComplete="new-password"
        placeholder="Répète ton mot de passe"
        disabled={isSubmitting}
        error={errors.confirmPassword?.message}
        registration={register("confirmPassword")}
      />

      <InviteCodeField
        id="invite-code"
        disabled={isSubmitting}
        invite={invite}
      />

      <LegalCheckbox
        disabled={isSubmitting}
        error={errors.acceptedLegal?.message}
        registration={register("acceptedLegal")}
      />

      {errors.root?.server && (
        <Notice kind="error">{errors.root.server.message}</Notice>
      )}

      <SubmitButton busy={isSubmitting} busyLabel="Création...">
        Créer mon compte
      </SubmitButton>
    </form>
  );
}
