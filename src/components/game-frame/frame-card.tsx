"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";
import Link from "next/link";

import { BUTTON, BUTTON_YELLOW } from "@/components/arcade-styles";
import { cn } from "cn";

/**
 * The white card shown above a game: pause, end, questions. The browser keeps
 * the focus inside. Escape calls `onClose`, or does nothing without it.
 */
export function FrameCard({
  title,
  children,
  actions,
  onClose,
  className,
}: {
  title: ReactNode;
  children?: ReactNode;
  actions?: ReactNode;
  onClose?: () => void;
  className?: string;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    // Not the first button: the end of a match can come while the player is
    // still hitting Space.
    element?.focus();
    return () => element?.close();
  }, []);

  return (
    <dialog
      ref={dialog}
      tabIndex={-1}
      aria-labelledby={titleId}
      onCancel={(event) => event.preventDefault()}
      onKeyDown={(event) => {
        if (event.key !== "Escape") return;
        // The game listens to Escape too.
        event.preventDefault();
        event.stopPropagation();
        onClose?.();
      }}
      className={cn(
        "m-auto outline-none max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-[420px] overflow-y-auto rounded-[24px] bg-[#fffdf7] p-6 text-center text-[#14102b] shadow-[0_18px_44px_#14102b80] backdrop:bg-[#14102b]/60",
        className,
      )}
    >
      <h2
        id={titleId}
        className="font-(family-name:--font-lilita) text-[32px] leading-none text-balance"
      >
        {title}
      </h2>
      {children && (
        <div className="mt-3 text-[17px] text-[#6b6380]">{children}</div>
      )}
      {actions && <div className="mt-6 flex flex-col gap-3">{actions}</div>}
    </dialog>
  );
}

const PLAIN =
  "min-h-12 rounded-2xl border-2 border-[#d8d2e6] bg-white px-4 text-[17px] font-semibold outline-[#5b3fd0] transition-colors hover:border-[#a79fc9] focus-visible:outline-3 focus-visible:outline-offset-2 disabled:opacity-50 motion-reduce:transition-none";
const MAIN = cn(
  BUTTON,
  BUTTON_YELLOW,
  "min-h-[56px] px-4 text-[23px] focus-visible:outline-[#5b3fd0] disabled:opacity-60",
);

interface CardActionProps {
  children: ReactNode;
  /** The yellow one. */
  main?: boolean;
  disabled?: boolean;
}

export function CardButton({
  main,
  onClick,
  ...props
}: CardActionProps & { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn("cursor-pointer", main ? MAIN : PLAIN)}
      {...props}
    />
  );
}

export function CardLink({
  main,
  href,
  onClick,
  children,
}: CardActionProps & { href: string; onClick?: () => void }) {
  return (
    <Link
      href={href}
      onClick={onClick}
      className={main ? MAIN : cn(PLAIN, "flex items-center justify-center")}
    >
      {children}
    </Link>
  );
}
