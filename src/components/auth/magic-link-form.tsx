"use client";

import { useEffect, useState } from "react";
import { Mail01Icon, UserIcon } from "@hugeicons/core-free-icons";
import { useForm, type Resolver } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";

import {
  Field,
  LegalCheckbox,
  LINK,
  Notice,
  SECONDARY,
  SubmitButton,
} from "@/components/auth/form-parts";
import { InviteCodeField } from "@/components/auth/invite-code-field";
import { authClient } from "@/lib/auth-client";
import { describeAuthError } from "@/lib/auth/errors";
import {
  magicLinkSignInSchema,
  magicLinkSignUpSchema,
} from "@/lib/validation/auth";

/** Seconds before a second link can be requested for the same address. */
const RESEND_COOLDOWN_SECONDS = 60;

interface MagicLinkFormValues {
  email: string;
  name?: string;
  inviteCode?: string;
  acceptedLegal?: boolean;
}

interface MagicLinkFormProps {
  mode: "sign-in" | "sign-up";
  /** Where to land after a successful verification. */
  callbackURL: string;
  /** Where the server sends the visitor on a link error. */
  errorCallbackURL?: string;
  submitLabel?: string;
  /** The page changes its title and its dice once the link is sent. */
  onSentChange: (sent: boolean) => void;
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

  const [submitted, setSubmitted] = useState(false);
  const [submittedEmail, setSubmittedEmail] = useState("");
  const [cooldown, setCooldown] = useState(0);
  const [notice, setNotice] = useState<{
    kind: "ok" | "error";
    text: string;
  } | null>(null);
  const [payload, setPayload] = useState<Record<string, unknown> | null>(null);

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
    defaultValues: { email: "", name: "", inviteCode: "", acceptedLegal: false },
    mode: "onSubmit",
  });

  // Ticking cooldown, cleared on unmount.
  useEffect(() => {
    if (cooldown <= 0) {
      return;
    }

    const id = setTimeout(
      () => setCooldown((value) => Math.max(0, value - 1)),
      1000,
    );

    return () => clearTimeout(id);
  }, [cooldown]);

  function buildPayload(values: MagicLinkFormValues) {
    return {
      email: values.email,
      callbackURL,
      ...(errorCallbackURL ? { errorCallbackURL } : {}),
      ...(isSignUp && values.name
        ? { name: values.name, metadata: { name: values.name } }
        : {}),
      ...(isSignUp && values.inviteCode ? { inviteCode: values.inviteCode } : {}),
    };
  }

  async function onSubmit(values: MagicLinkFormValues) {
    clearErrors("root.server");
    setNotice(null);

    const requestPayload = buildPayload(values);
    const { error } = await authClient.signIn.magicLink(requestPayload);

    if (error) {
      setError("root.server", {
        type: "server",
        message: describeAuthError(error),
      });

      return;
    }

    setPayload(requestPayload);
    setSubmittedEmail(values.email);
    setSubmitted(true);
    onSentChange(true);
    setCooldown(RESEND_COOLDOWN_SECONDS);
  }

  async function handleResend() {
    if (cooldown > 0 || isSubmitting || !payload) {
      return;
    }

    setNotice(null);
    const { error } = await authClient.signIn.magicLink(
      payload as Parameters<typeof authClient.signIn.magicLink>[0],
    );

    if (error) {
      setNotice({ kind: "error", text: describeAuthError(error) });

      return;
    }

    setNotice({ kind: "ok", text: "Un nouveau lien vient d’être envoyé." });
    setCooldown(RESEND_COOLDOWN_SECONDS);
  }

  function handleUseAnotherEmail() {
    const current = getValues("email");

    reset({
      email: current,
      name: getValues("name"),
      inviteCode: getValues("inviteCode"),
      acceptedLegal: getValues("acceptedLegal"),
    });
    setSubmitted(false);
    onSentChange(false);
    setSubmittedEmail("");
    setPayload(null);
    setNotice(null);
    setCooldown(0);
  }

  if (submitted) {
    return (
      <div className="space-y-3">
        <Notice kind="ok">
          Si un compte existe pour{" "}
          <strong className="wrap-anywhere">{submittedEmail}</strong>, tu recevras
          un lien de connexion, valable 10 minutes. Pense à regarder tes spams.
        </Notice>

        {notice && <Notice kind={notice.kind}>{notice.text}</Notice>}

        <button
          type="button"
          onClick={handleResend}
          disabled={cooldown > 0 || isSubmitting}
          className={SECONDARY}
        >
          {cooldown > 0
            ? `Renvoyer le lien (${cooldown} s)`
            : "Renvoyer le lien"}
        </button>

        <p className="pt-2 text-center text-[15px]">
          <button type="button" onClick={handleUseAnotherEmail} className={LINK}>
            Utiliser un autre e-mail
          </button>
        </p>
      </div>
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
          error={errors.inviteCode?.message}
          registration={register("inviteCode")}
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
