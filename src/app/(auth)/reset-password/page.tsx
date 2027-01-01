"use client";

import Link from "next/link";
import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { LockPasswordIcon } from "@hugeicons/core-free-icons";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";

import AuthShell, { AuthLoading } from "@/components/auth/auth-shell";
import {
  Field,
  Notice,
  PRIMARY,
  SubmitButton,
} from "@/components/auth/form-parts";
import { MailHead } from "@/components/auth/mail-sent";
import { authClient } from "@/lib/auth-client";
import { answered, describeAuthError, isDeadLink } from "@/lib/auth/errors";
import {
  resetPasswordSchema,
  type ResetPasswordInput,
} from "@/lib/validation/auth";
import { cn } from "cn";

const BACK = { backHref: "/sign-in", backLabel: "Retour à la connexion" };

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={<AuthLoading />}>
      <ResetPasswordContent />
    </Suspense>
  );
}

function ResetPasswordContent() {
  const searchParams = useSearchParams();
  const token = searchParams.get("token");

  const [refused, setRefused] = useState(false);
  const [isReset, setIsReset] = useState(false);

  if (isReset) {
    return (
      <AuthShell
        {...BACK}
        visual="violet"
        heading="C’est changé."
        phrase="Reviens dans la partie."
      >
        <div className="space-y-4">
          <Notice kind="ok">
            Tu peux te connecter avec ton nouveau mot de passe.
          </Notice>
          <Link href="/sign-in" className={PRIMARY}>
            Se connecter
          </Link>
        </div>
      </AuthShell>
    );
  }

  // Refused when the page opens, or later when the password is sent.
  if (!token || searchParams.get("error") || refused) {
    return (
      <AuthShell
        {...BACK}
        visual="cyan"
        mail
        phrase="On relance le dé."
      >
        <MailHead old title="Ce lien ne marche plus">
          Il a expiré ou a déjà servi. Il t’en faut un nouveau pour changer ton mot de passe.
        </MailHead>
        <Link href="/forgot-password" className={cn(PRIMARY, "mt-[18px] mb-4")}>
          Demander un nouveau lien
        </Link>
      </AuthShell>
    );
  }

  return (
    <NewPassword
      token={token}
      onRefused={() => setRefused(true)}
      onReset={() => setIsReset(true)}
    />
  );
}

function NewPassword({
  token,
  onRefused,
  onReset,
}: {
  token: string;
  onRefused: () => void;
  onReset: () => void;
}) {
  const {
    register,
    handleSubmit,
    control,
    setError,
    clearErrors,
    formState: { errors, isSubmitting },
  } = useForm<ResetPasswordInput>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: { password: "", confirmPassword: "" },
  });

  const [password, confirmPassword] = useWatch({
    control,
    name: ["password", "confirmPassword"],
  });
  const passwordsMatch = password.length > 0 && password === confirmPassword;

  async function onSubmit(data: ResetPasswordInput) {
    clearErrors("root.server");

    const { error } = await answered(
      authClient.resetPassword({ newPassword: data.password, token }),
    );

    if (error) {
      if (isDeadLink(error.code ?? null)) {
        onRefused();
        return;
      }

      setError("root.server", {
        type: "server",
        message: describeAuthError(error),
      });

      return;
    }

    onReset();
  }

  return (
    <AuthShell
      {...BACK}
      visual="violet"
      heading="Nouveau mot de passe."
      phrase="Reviens dans la partie."
    >
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        <Field
          id="password"
          label="Nouveau mot de passe"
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
          error={
            confirmPassword.length > 0 && !passwordsMatch
              ? "Les deux mots de passe sont différents."
              : undefined
          }
          hint={
            passwordsMatch && (
              <span role="status" className="font-semibold text-[#0a7a41]">
                Les deux sont pareils.
              </span>
            )
          }
          registration={register("confirmPassword")}
        />

        {errors.root?.server && (
          <Notice kind="error">{errors.root.server.message}</Notice>
        )}

        <SubmitButton
          busy={isSubmitting}
          busyLabel="Changement..."
          disabled={isSubmitting || !passwordsMatch}
        >
          Changer mon mot de passe
        </SubmitButton>
      </form>
    </AuthShell>
  );
}
