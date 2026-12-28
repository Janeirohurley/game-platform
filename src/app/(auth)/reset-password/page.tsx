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
import { authClient } from "@/lib/auth-client";
import { describeAuthError, isDeadLink } from "@/lib/auth/errors";
import {
  resetPasswordSchema,
  type ResetPasswordInput,
} from "@/lib/validation/auth";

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
        visual="orange"
        heading="Ce lien ne marche plus."
        phrase="On relance le dé."
      >
        <div className="space-y-4">
          <Notice kind="error">
            Ce lien a expiré ou a déjà servi. Demandes-en un nouveau pour
            changer ton mot de passe.
          </Notice>
          <Link href="/forgot-password" className={PRIMARY}>
            Demander un nouveau lien
          </Link>
        </div>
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

    const { error } = await authClient.resetPassword({
      newPassword: data.password,
      token,
    });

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
