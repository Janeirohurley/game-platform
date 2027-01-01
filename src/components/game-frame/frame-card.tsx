"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";
import Link from "next/link";

import { BUTTON, BUTTON_YELLOW } from "@/components/arcade-styles";
import { cn } from "cn";

const CARD =
  "rounded-[24px] bg-[#fffdf7] p-6 shadow-[0_18px_44px_#14102b80]";

/**
 * `data-end` marks the card and its picture: the confetti fall behind them.
 *
 * The white card shown above a game: pause, end, questions. The browser keeps
 * the focus inside. Escape calls `onClose`, or does nothing without it.
 */
export function FrameCard({
  title,
  image,
  art,
  children,
  actions,
  onClose,
  className,
}: {
  title: ReactNode;
  /** Half above the card. */
  image?: ReactNode;
  /** A drawing standing on the edge of the card: something went wrong. */
  art?: ReactNode;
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
    // On a low screen `showModal` has scrolled to the first button.
    element?.scrollTo(0, 0);
    return () => element?.close();
  }, []);

  const content = (
    <>
      {image && (
        <div data-end className="mx-auto -mt-[92px] mb-3 w-fit lg:-mt-[112px]">
          {image}
        </div>
      )}
      <h2
        id={titleId}
        className={cn("font-(family-name:--font-lilita) text-balance", art ? "text-[31px] leading-[1.05]" : "text-[32px] leading-none")}
      >
        {title}
      </h2>
      {children && (
        <div className={cn("text-[17px]", art ? "mt-2.5 leading-[25px] text-pretty text-[#4c4561]" : "mt-3 text-[#6b6380]")}>{children}</div>
      )}
      {actions && <div className={cn("flex flex-col", art ? "mt-5 gap-3.5" : "mt-6 gap-3")}>{actions}</div>}
    </>
  );

  return (
    <dialog
      ref={dialog}
      role={art ? "alertdialog" : undefined}
      data-end={image ? undefined : true}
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
        "m-auto outline-none max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] overflow-y-auto text-center text-[#14102b] backdrop:bg-[#14102b]/60",
        // The dialog scrolls: a picture above the card needs room inside it.
        image || art ? "bg-transparent" : CARD,
        art && "backdrop:bg-[#14102b]/87",
        "max-w-[420px]",
        className,
        image && "p-0 pt-[72px] lg:p-0 lg:pt-[88px]",
      )}
    >
      {art ? (
        <>
          <div className="relative mx-auto -mb-[7px] w-[min(330px,88%)]">{art}</div>
          <div className={cn(CARD, "rounded-[26px] pt-[26px] pb-3 shadow-none")}>{content}</div>
        </>
      ) : image ? <div data-end className={cn(CARD, "shadow-none lg:px-9")}>
          {content}
        </div> : content}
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

const TONES = {
  mauve:
    "min-h-[52px] rounded-[15px] bg-[#ece7f7] px-4 text-[17px] font-bold text-[#14102b] shadow-[0_4px_0_#c9c0e0]",
  red: "min-h-[52px] rounded-[15px] bg-[#d3301f] px-4 text-[17px] font-bold text-white shadow-[0_4px_0_#8f2015]",
  link: "min-h-11 rounded-lg px-2 font-bold text-[#5b3fd0] hover:underline",
};
const TONE =
  "outline-[#5b3fd0] transition-transform focus-visible:outline-3 focus-visible:outline-offset-2 active:translate-y-0.5 disabled:opacity-60 motion-reduce:transition-none";

interface CardActionProps {
  children: ReactNode;
  tone?: keyof typeof TONES;
  /** The yellow one. */
  main?: boolean;
  disabled?: boolean;
}

export function CardButton({
  main,
  tone,
  onClick,
  ...props
}: CardActionProps & { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn("cursor-pointer", main ? MAIN : tone ? cn(TONE, TONES[tone]) : PLAIN)}
      {...props}
    />
  );
}

export function CardLink({
  main,
  tone,
  href,
  onClick,
  children,
}: CardActionProps & { href: string; onClick?: () => void }) {
  return (
    <Link
      href={href}
      onClick={onClick}
      className={main ? MAIN : cn(tone ? cn(TONE, TONES[tone]) : PLAIN, "flex items-center justify-center")}
    >
      {children}
    </Link>
  );
}
