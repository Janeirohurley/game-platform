"use client";

import { useState } from "react";
import { Mail01Icon, UserIcon } from "@hugeicons/core-free-icons";
import { useForm, type Resolver } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";

import {
  Field,
  LegalCheckbox,
  Notice,
  SubmitButton,
} from "@/components/auth/form-parts";
import { InviteCodeField, useInvite } from "@/components/auth/invite-code-field";
import { MailSent, OTHER_MAIL } from "@/components/auth/mail-sent";
import { authClient } from "@/lib/auth-client";
import { answered, describeAuthError } from "@/lib/auth/errors";
import {
  magicLinkSignInSchema,
  magicLinkSignUpSchema,
} from "@/lib/validation/auth";

interface MagicLinkFormValues {
  email: string;
  name?: string;
  acceptedLegal?: boolean;
}

/** The link is on its way, then dead; null: the form is shown. */
export type LinkState = "sent" | "expired" | null;

interface MagicLinkFormProps {
  mode: "sign-in" | "sign-up";
  /** Where to land after a successful verification. */
  callbackURL: string;
  /** Where the server sends the visitor on a link error. */
  errorCallbackURL?: string;
  submitLabel?: string;
  /** The page changes its title and its dice once the link is sent. */
  onSentChange: (sent: LinkState) => void;
}

/**
 * The passwordless form shared by sign-in and sign-up.
 *
 * A single mechanism — Better Auth's magic-link plugin — backs both
 * screens; only the optional username field and the copy differ.
 */
export default function MagicLinkForm({
  mode,
  callbackURL,
  errorCallbackURL,
  submitLabel = "Recevoir mon lien",
  onSentChange,
}: MagicLinkFormProps) {
  const isSignUp = mode === "sign-up";

  const invite = useInvite();
  /** What was sent, to send the same again. */
  const [payload, setPayload] = useState<ReturnType<typeof buildPayload> | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    setError,
    clearErrors,
    getValues,
    formState: { errors, isSubmitting },
  } = useForm<MagicLinkFormValues>({
    resolver: zodResolver(
      isSignUp ? magicLinkSignUpSchema : magicLinkSignInSchema,
    ) as Resolver<MagicLinkFormValues>,
    defaultValues: { email: "", name: "", acceptedLegal: false },
    mode: "onSubmit",
  });

  function buildPayload(values: MagicLinkFormValues) {
    return {
      email: values.email,
      callbackURL,
      ...(errorCallbackURL ? { errorCallbackURL } : {}),
      ...(isSignUp && values.name
        ? { name: values.name, metadata: { name: values.name } }
        : {}),
    };
  }

  async function onSubmit(values: MagicLinkFormValues) {
    clearErrors("root.server");

    const friend = isSignUp ? await invite.check() : {};
    if (!friend) return;
    const requestPayload = { ...buildPayload(values), ...friend };
    const { error } = await answered(authClient.signIn.magicLink(requestPayload));

    if (error) {
      setError("root.server", {
        type: "server",
        message: describeAuthError(error),
      });

      return;
    }

    setPayload(requestPayload);
    onSentChange("sent");
  }

  function handleUseAnotherEmail() {
    const current = getValues("email");

    reset({
      email: current,
      name: getValues("name"),
      acceptedLegal: getValues("acceptedLegal"),
    });
    onSentChange(null);
    setPayload(null);
  }

  if (payload) {
    return (
      <MailSent
        kind="link"
        email={payload.email}
        resend={() => answered(authClient.signIn.magicLink(payload))}
        onExpired={(expired) => onSentChange(expired ? "expired" : "sent")}
        other={
          <button type="button" onClick={handleUseAnotherEmail} className={OTHER_MAIL}>
            Utiliser un autre e-mail
          </button>
        }
      />
    );
  }

  return (
    <form className="space-y-4" onSubmit={handleSubmit(onSubmit)} noValidate>
      {isSignUp && (
        <Field
          id="magic-name"
          label="Pseudo"
          icon={UserIcon}
          type="text"
          autoComplete="username"
          placeholder="Choisis un pseudo"
          disabled={isSubmitting}
          error={errors.name?.message}
          registration={register("name")}
        />
      )}

      <Field
        id="magic-email"
        label="Adresse e-mail"
        icon={Mail01Icon}
        type="email"
        autoComplete="email"
        placeholder="toi@exemple.com"
        disabled={isSubmitting}
        error={errors.email?.message}
        registration={register("email")}
      />

      {isSignUp && (
        <InviteCodeField
          id="magic-invite-code"
          disabled={isSubmitting}
          invite={invite}
        />
      )}

      {isSignUp && (
        <LegalCheckbox
          disabled={isSubmitting}
          error={errors.acceptedLegal?.message}
          registration={register("acceptedLegal")}
        />
      )}

      {errors.root?.server && (
        <Notice kind="error">{errors.root.server.message}</Notice>
      )}

      <SubmitButton busy={isSubmitting} busyLabel="Envoi en cours...">
        {submitLabel}
      </SubmitButton>

      <p className="text-center text-sm text-balance text-[#6b6380]">
        Sans mot de passe — le lien est valable 10 minutes.
      </p>
    </form>
  );
}
