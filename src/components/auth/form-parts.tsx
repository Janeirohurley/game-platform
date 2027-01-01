"use client";

import Link from "next/link";
import { useState, useSyncExternalStore, type ComponentProps, type ReactNode } from "react";
import { HugeiconsIcon, type IconSvgElement } from "@hugeicons/react";
import { EyeIcon, EyeOffIcon } from "@hugeicons/core-free-icons";
import type { UseFormRegisterReturn } from "react-hook-form";

import { BUTTON, BUTTON_YELLOW } from "@/components/arcade-styles";
import { cn } from "cn";

/** White outlines would be lost on the white card. */
const FOCUS_ON_CARD =
  "focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-[#5b3fd0]";

export const LINK = cn(
  FOCUS_ON_CARD,
  "rounded font-semibold text-[#5b3fd0] underline-offset-4 hover:underline",
);

export const PRIMARY = cn(
  BUTTON,
  BUTTON_YELLOW,
  FOCUS_ON_CARD,
  "h-14 w-full px-2 text-[min(22px,5.3vw)] disabled:cursor-not-allowed disabled:opacity-60",
);

export const SECONDARY = cn(
  FOCUS_ON_CARD,
  "flex h-[50px] w-full items-center justify-center rounded-2xl border-2 border-[#dcd7ec] bg-white px-4 font-semibold text-[#14102b] transition-colors hover:border-[#5b3fd0] disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:border-[#dcd7ec]",
);

export function SubmitButton({
  busy,
  busyLabel,
  children,
  disabled = busy,
}: {
  busy: boolean;
  busyLabel: string;
  children: ReactNode;
  disabled?: boolean;
}) {
  // Sent before the page is ready, the browser would write the e-mail and the
  // password in the address. A closed button stops the Enter key too.
  const ready = useSyncExternalStore(() => () => {}, () => true, () => false);
  return (
    <button
      type="submit"
      disabled={disabled || !ready}
      aria-busy={busy}
      className={PRIMARY}
    >
      {busy ? (
        <>
          <span
            aria-hidden
            className="mr-2.5 size-5 animate-spin rounded-full border-3 border-current border-t-transparent motion-reduce:animate-none"
          />
          {busyLabel}
        </>
      ) : (
        children
      )}
    </button>
  );
}

export function Notice({
  kind,
  children,
}: {
  kind: "ok" | "error";
  children: ReactNode;
}) {
  return (
    <div
      role={kind === "ok" ? "status" : "alert"}
      className={cn(
        "rounded-2xl px-4 py-3 text-[15px] leading-snug",
        kind === "ok"
          ? "bg-[#e2f5ea] text-[#0a5a31]"
          : "bg-[#fde8e5] text-[#a3231a]",
      )}
    >
      {children}
    </div>
  );
}

export function FieldError({ id, children }: { id?: string; children: ReactNode }) {
  return (
    <p id={id} role="alert" className="mt-1.5 text-sm leading-snug text-[#b3261c]">
      {children}
    </p>
  );
}

type FieldProps = Omit<ComponentProps<"input">, "name"> & {
  id: string;
  label: string;
  icon: IconSvgElement;
  registration: UseFormRegisterReturn;
  error?: string;
  /** Help under the field, replaced by the error. */
  hint?: ReactNode;
  /** Right of the label. */
  aside?: ReactNode;
};

/** Label, icon, input and message. A password gets its show button. */
export function Field({
  id,
  label,
  icon,
  registration,
  error,
  hint,
  aside,
  type,
  ...input
}: FieldProps) {
  const [shown, setShown] = useState(false);
  const password = type === "password";
  const messageId = `${id}-message`;

  return (
    <div>
      <div className="mb-1.5 flex items-baseline justify-between gap-3">
        <label htmlFor={id} className="text-[15px] font-semibold">
          {label}
        </label>
        {aside}
      </div>

      <div className="relative">
        <HugeiconsIcon
          icon={icon}
          size={19}
          strokeWidth={1.8}
          className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#6b6380]"
        />
        <input
          id={id}
          type={password && shown ? "text" : type}
          aria-invalid={Boolean(error)}
          aria-describedby={error || hint ? messageId : undefined}
          className={cn(
            "h-[46px] w-full rounded-[14px] border-2 border-[#dcd7ec] bg-white pl-11 text-base text-[#14102b] outline-none transition-colors placeholder:text-[#857d9b] focus:border-[#5b3fd0] disabled:cursor-not-allowed disabled:opacity-60 aria-[invalid=true]:border-[#e23a2b] lg:h-[50px]",
            password ? "pr-12" : "pr-3.5",
          )}
          {...input}
          {...registration}
        />
        {password && (
          <button
            type="button"
            onClick={() => setShown((value) => !value)}
            disabled={input.disabled}
            aria-label={
              shown ? "Masquer le mot de passe" : "Afficher le mot de passe"
            }
            className={cn(
              FOCUS_ON_CARD,
              "absolute right-1.5 top-1/2 grid size-9 -translate-y-1/2 place-items-center rounded-lg text-[#6b6380] transition-colors hover:text-[#14102b] disabled:cursor-not-allowed",
            )}
          >
            <HugeiconsIcon
              icon={shown ? EyeOffIcon : EyeIcon}
              size={20}
              strokeWidth={1.8}
            />
          </button>
        )}
      </div>

      {error ? (
        <FieldError id={messageId}>{error}</FieldError>
      ) : (
        hint && (
          <div id={messageId} className="mt-1.5 text-sm text-[#6b6380]">
            {hint}
          </div>
        )
      )}
    </div>
  );
}

export function LegalCheckbox({
  registration,
  error,
  disabled,
}: {
  registration: UseFormRegisterReturn;
  error?: string;
  disabled: boolean;
}) {
  return (
    <div>
      <label className="flex cursor-pointer items-start gap-2.5 text-sm leading-snug text-[#6b6380]">
        <input
          type="checkbox"
          disabled={disabled}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? "legal-message" : undefined}
          className={cn(
            FOCUS_ON_CARD,
            "size-5 shrink-0 accent-[#5b3fd0] aria-[invalid=true]:outline-2 aria-[invalid=true]:outline-[#e23a2b]",
          )}
          {...registration}
        />
        <span>
          J’accepte les{" "}
          <Link href="/terms" className={LINK}>
            conditions d’utilisation
          </Link>{" "}
          et la{" "}
          <Link href="/privacy" className={LINK}>
            politique de confidentialité
          </Link>
          .
        </span>
      </label>
      {error && <FieldError id="legal-message">{error}</FieldError>}
    </div>
  );
}

export type AuthMethod = "magic" | "password";

const METHODS = [
  ["magic", "Lien magique"],
  ["password", "Mot de passe"],
] as const;

export function MethodTabs({
  label,
  method,
  onChange,
}: {
  label: string;
  method: AuthMethod;
  onChange: (method: AuthMethod) => void;
}) {
  return (
    <div
      role="tablist"
      aria-label={label}
      className="mb-5 grid grid-cols-2 gap-1 rounded-2xl bg-[#ece7fa] p-1"
    >
      {METHODS.map(([id, title]) => (
        <button
          key={id}
          type="button"
          role="tab"
          id={`tab-${id}`}
          aria-selected={method === id}
          aria-controls={`panel-${id}`}
          onClick={() => onChange(id)}
          className={cn(
            FOCUS_ON_CARD,
            "h-10 rounded-xl text-[15px] font-semibold text-[#6b6380] transition-colors aria-selected:bg-white aria-selected:text-[#5b3fd0] aria-selected:shadow-sm",
          )}
        >
          {title}
        </button>
      ))}
    </div>
  );
}

/** Line under the form: « Pas encore de compte ? Créer un compte ». */
export function OtherWay({
  question,
  href,
  children,
}: {
  question: string;
  href: string;
  children: ReactNode;
}) {
  return (
    <p className="mt-5 text-center text-[15px] text-[#6b6380]">
      {question}{" "}
      <Link href={href} className={LINK}>
        {children}
      </Link>
    </p>
  );
}
