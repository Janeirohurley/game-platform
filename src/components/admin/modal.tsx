"use client";

import {
  useId,
  useLayoutEffect,
  useRef,
  useState,
  useTransition,
  type ReactNode,
} from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import { cn } from "cn";
import { AdminIcon } from "./icons";
import { BUTTON_LILITA, BUTTON_MAUVE, BUTTON_RED, FOCUS, LILITA } from "./ui";

/**
 * The browser keeps the focus inside a modal <dialog>, and gives it back when
 * it closes. Escape and a press outside call `onClose`.
 */
export function ModalFrame({
  label,
  labelledBy,
  className,
  onClose,
  children,
}: {
  label?: string;
  labelledBy?: string;
  className?: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);

  // Before the element leaves the page: a closed <dialog> gives the focus back.
  useLayoutEffect(() => {
    const element = dialog.current;
    const page = document.documentElement;
    // A menu which opened the window is gone at the end: its button takes the focus.
    const menu = document.activeElement?.closest("[role=menu]");
    const opener = menu && document.getElementById(menu.getAttribute("aria-labelledby") ?? "");
    const before = page.style.overflow;
    element?.showModal();
    page.style.overflow = "hidden";
    return () => {
      page.style.overflow = before;
      element?.close();
      opener?.focus();
    };
  }, []);

  return (
    <dialog
      ref={dialog}
      aria-label={label}
      aria-labelledby={labelledBy}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      className={cn("text-left font-normal text-[#14102b] outline-none backdrop:bg-[#14102b]/55", className)}
    >
      {children}
    </dialog>
  );
}

/** The white window of the design. */
export function Modal({
  title,
  subtitle,
  onClose,
  wide,
  children,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  onClose: () => void;
  wide?: boolean;
  children: ReactNode;
}) {
  const titleId = useId();
  return (
    <ModalFrame
      labelledBy={titleId}
      onClose={onClose}
      className={cn(
        "m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] overflow-y-auto overscroll-contain rounded-[22px] bg-white shadow-[0_18px_44px_#14102b80]",
        wide ? "max-w-[560px]" : "max-w-[480px]",
      )}
    >
      <div className="px-5 pt-5 pb-9 lg:px-[30px] lg:pt-[25px] lg:pb-8">
        <div className="flex items-start gap-3">
          <h2
            id={titleId}
            className={cn(LILITA, "min-w-0 flex-1 text-2xl leading-[29px] break-words lg:text-[27px] lg:leading-8")}
          >
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className={cn("-m-2 grid size-11 shrink-0 cursor-pointer place-items-center rounded-xl text-[#6b6380] hover:bg-[#ece7f7]", FOCUS)}
          >
            <AdminIcon name="close" className="size-6" />
          </button>
        </div>
        {subtitle && <p className="mt-1.5 text-[15px] leading-5 text-[#6b6380]">{subtitle}</p>}
        {children}
      </div>
    </ModalFrame>
  );
}

/** « Annuler » and the action of the window. */
export function ModalActions({
  onClose,
  children,
  danger,
  disabled,
  pending,
  error,
}: {
  onClose: () => void;
  children: ReactNode;
  danger?: boolean;
  disabled?: boolean;
  pending?: boolean;
  error?: string | null;
}) {
  return (
    <>
    {error && (
      <p role="alert" className="mt-4 rounded-xl bg-[#fde8e5] px-3.5 py-2.5 text-[15px] leading-5 font-semibold text-[#a92318]">
        {error}
      </p>
    )}
    <div className={cn("mt-7 grid gap-2.5", danger ? "grid-cols-2" : "grid-cols-[2fr_3fr]")}>
      <button type="button" onClick={onClose} className={cn(BUTTON_MAUVE, "h-12 px-2 text-base")}>
        Annuler
      </button>
      <button
        type="submit"
        disabled={disabled || pending}
        className={cn(danger ? BUTTON_RED : BUTTON_LILITA, "h-[46px] px-2", danger && "text-base")}
      >
        {pending ? "Un instant…" : children}
      </button>
    </div>
    </>
  );
}

export interface ActionResult {
  ok: boolean;
  message: string;
}

/**
 * Runs an admin action once, says what really happened, then reads the page
 * again. A second press while it runs does nothing. In a window, which covers
 * the messages of the page, show `error` instead.
 */
export function useAdminAction({ inWindow = false } = {}) {
  const router = useRouter();
  const running = useRef(false);
  const [sending, setPending] = useState(false);
  // Until the fresh page is there: the old value never comes back for a moment.
  const [refreshing, startRefresh] = useTransition();
  const pending = sending || refreshing;
  const [error, setError] = useState<string | null>(null);

  function fail(message: string) {
    if (inWindow) setError(message);
    else toast.error(message);
  }

  async function run(action: () => Promise<ActionResult>, onDone?: () => void) {
    if (running.current) return;
    running.current = true;
    setPending(true);
    setError(null);
    try {
      const result = await action();
      if (result.ok) {
        toast.success(result.message);
        onDone?.();
        startRefresh(() => router.refresh());
      } else {
        fail(result.message);
      }
    } catch {
      fail("Ça n’a pas marché. Réessaie.");
    } finally {
      running.current = false;
      setPending(false);
    }
  }

  return { pending, error, run };
}
