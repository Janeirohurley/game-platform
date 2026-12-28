"use client";

import { useState } from "react";
import { Mail01Icon } from "@hugeicons/core-free-icons";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";

import AuthShell from "@/components/auth/auth-shell";
import {
  Field,
  Notice,
  OtherWay,
  SECONDARY,
  SubmitButton,
} from "@/components/auth/form-parts";
import { authClient } from "@/lib/auth-client";
import { describeAuthError } from "@/lib/auth/errors";
import {
  forgotPasswordSchema,
  type ForgotPasswordInput,
} from "@/lib/validation/auth";

export default function ForgotPasswordPage() {
  const [submittedEmail, setSubmittedEmail] = useState("");
  const [submitted, setSubmitted] = useState(false);

  const {
    register,
    handleSubmit,
    reset,
    setError,
    clearErrors,
    formState: { errors, isSubmitting },
  } = useForm<ForgotPasswordInput>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: { email: "" },
  });

  async function onSubmit(data: ForgotPasswordInput) {
    clearErrors("root.server");

    const { error } = await authClient.requestPasswordReset({
      email: data.email,
      redirectTo: `${window.location.origin}/reset-password`,
    });

    if (error) {
      setError("root.server", {
        type: "server",
        message: describeAuthError(error),
      });

      return;
    }

    setSubmittedEmail(data.email);
    setSubmitted(true);
  }

  function handleTryAnotherEmail() {
    setSubmitted(false);
    setSubmittedEmail("");
    reset({ email: "" });
  }

  return (
    <AuthShell
      visual={submitted ? "cyan" : "violet"}
      heading={submitted ? "Regarde tes e-mails." : "Mot de passe oublié ?"}
      description={
        submitted
          ? undefined
          : "Saisis l’e-mail de ton compte. On t’envoie un lien pour choisir un nouveau mot de passe."
      }
      phrase="Reviens dans la partie."
      backHref="/sign-in"
      backLabel="Retour à la connexion"
    >
      {submitted ? (
        <div className="space-y-4">
          <Notice kind="ok">
            Si un compte existe pour{" "}
            <strong className="wrap-anywhere">{submittedEmail}</strong>, tu recevras
            un lien pour changer ton mot de passe. Pense à regarder tes spams.
          </Notice>

          <button
            type="button"
            onClick={handleTryAnotherEmail}
            className={SECONDARY}
          >
            Essayer un autre e-mail
          </button>
        </div>
      ) : (
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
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

          {errors.root?.server && (
            <Notice kind="error">{errors.root.server.message}</Notice>
          )}

          <SubmitButton busy={isSubmitting} busyLabel="Envoi en cours...">
            Recevoir le lien
          </SubmitButton>
        </form>
      )}

      <OtherWay question="Tu t’en souviens ?" href="/sign-in">
        Se connecter
      </OtherWay>
    </AuthShell>
  );
}
