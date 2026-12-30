"use client";

import { useEffect, useState } from "react";
import { UserGroupIcon } from "@hugeicons/core-free-icons";
import type { UseFormRegisterReturn } from "react-hook-form";

import { Field } from "@/components/auth/form-parts";
import { loadReferralMenu } from "@/lib/referral/client";

/** Only while the referral is open: otherwise the code would do nothing. */
export function InviteCodeField(props: {
  id: string;
  disabled: boolean;
  error?: string;
  registration: UseFormRegisterReturn;
}) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    void loadReferralMenu().then((referral) => setOpen(referral.open));
  }, []);
  if (!open) return null;
  return (
    <Field
      {...props}
      label="Code d’un ami (facultatif)"
      icon={UserGroupIcon}
      type="text"
      autoComplete="off"
      placeholder="Son code"
      hint="Pas besoin si tu as ouvert son lien."
    />
  );
}
