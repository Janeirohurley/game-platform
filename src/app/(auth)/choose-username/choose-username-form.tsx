"use client";

import { useState } from "react";
import { UserIcon } from "@hugeicons/core-free-icons";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";

import AuthShell from "@/components/auth/auth-shell";
import {
  Field,
  LegalCheckbox,
  SubmitButton,
} from "@/components/auth/form-parts";
import { chooseUsername } from "@/lib/profile/actions";
import {
  chooseUsernameSchema,
  type ChooseUsernameInput,
} from "@/lib/validation/auth";

/** Time to see the card turn over (700 ms) before leaving. */
const LEAVE_AFTER_MS = 1300;

export function ChooseUsernameForm({ redirectTo }: { redirectTo: string }) {
  const [accepted, setAccepted] = useState(false);

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<ChooseUsernameInput>({
    resolver: zodResolver(chooseUsernameSchema),
    defaultValues: { username: "", acceptedLegal: false },
  });

  async function onSubmit(data: ChooseUsernameInput) {
    const result = await chooseUsername(data).catch(() => ({
      success: false as const,
      message: "Connexion perdue. Réessaie dans un instant.",
    }));

    if (!result.success) {
      setError("username", { type: "server", message: result.message });
      return;
    }

    setAccepted(true);
    // A full load, so that the session kept in memory gets the new name.
    setTimeout(() => window.location.assign(redirectTo), LEAVE_AFTER_MS);
  }

  return (
    <AuthShell
      visual={accepted ? "ace" : "ace-back"}
      heading="Choisis ton pseudo."
      description="C’est le nom que les autres joueurs verront à table."
      phrase="Retourne ta carte, et joue."
    >
      <form className="space-y-4" onSubmit={handleSubmit(onSubmit)} noValidate>
        <Field
          id="username"
          label="Pseudo"
          icon={UserIcon}
          type="text"
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          placeholder="Choisis un pseudo"
          hint="3 à 24 lettres, chiffres ou _"
          disabled={isSubmitting || accepted}
          error={errors.username?.message}
          registration={register("username")}
        />

        <LegalCheckbox
          disabled={isSubmitting || accepted}
          error={errors.acceptedLegal?.message}
          registration={register("acceptedLegal")}
        />

        <SubmitButton
          busy={isSubmitting || accepted}
          busyLabel={accepted ? "C’est parti !" : "Un instant..."}
        >
          Prendre ma place
        </SubmitButton>
      </form>
    </AuthShell>
  );
}
