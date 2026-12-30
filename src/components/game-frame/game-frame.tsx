"use client";

import {
  useCallback,
  useId,
  useState,
  type ComponentType,
  type MouseEvent,
  type ReactNode,
} from "react";
import { LogOut, X, type LucideIcon } from "lucide-react";

import { ARCADE_FONTS } from "@/components/arcade-fonts";
import { BUTTON, BUTTON_YELLOW, FOCUS } from "@/components/arcade-styles";
import { cn } from "cn";

import { FreeAreaContext, type FreeArea } from "./free-area";
import { PlayerLabels, type FramePlayer } from "./player-label";

export type { FramePlayer };

/** A button at the top right. With a `panel` it opens it, like a menu. */
export interface FrameAction {
  label: string;
  icon: LucideIcon;
  pressed?: boolean;
  onClick?: () => void;
  panel?: ReactNode;
  badge?: ReactNode;
  /** Something is wrong or forbidden. */
  alert?: boolean;
}

/** After a click with a pointer, the keyboard goes back to the game. */
export function giveKeysBack(event: MouseEvent<HTMLElement>) {
  if (event.detail > 0) event.currentTarget.blur();
}

/** A double click plays: it must not change the theme of the site. */
export function keepDoubleClicks(frame: HTMLElement | null) {
  const stop = (event: Event) => event.stopPropagation();
  frame?.addEventListener("dblclick", stop);
  return () => frame?.removeEventListener("dblclick", stop);
}

const ROUND = cn(
  "grid size-9 shrink-0 cursor-pointer place-items-center rounded-xl bg-white text-[#14102b] shadow-[0_3px_10px_#14102b66] transition-colors hover:bg-[#ffeeb0] aria-pressed:bg-[#ffd54a] motion-reduce:transition-none min-[380px]:size-10 md:size-11",
  FOCUS,
);

export function ActionButton({
  action,
  above,
}: {
  action: FrameAction;
  /** Opens the panel above the bottom bar instead of under the header. */
  above?: boolean;
}) {
  const id = useId();
  const { icon: Icon, label, panel } = action;

  return (
    <>
      <button
        type="button"
        aria-label={label}
        title={label}
        aria-pressed={action.pressed}
        popoverTarget={panel ? id : undefined}
        onClick={(event) => {
          giveKeysBack(event);
          action.onClick?.();
        }}
        className={cn(ROUND, "relative", action.alert && "text-[#d92d20]")}
      >
        <Icon aria-hidden strokeWidth={2.4} className="size-5" />
        {action.badge !== undefined && (
          <span className="absolute -top-1 -right-1 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-[#5b3fd0] px-1 text-[11px] font-bold text-white">
            {action.badge}
          </span>
        )}
      </button>
      {panel && (
        <div
          id={id}
          popover="auto"
          aria-label={label}
          className={cn(
            "fixed inset-auto m-0 max-h-[70dvh] w-[260px] overflow-y-auto rounded-2xl bg-[#fffdf7] p-4 text-[#14102b] shadow-[0_18px_44px_#14102b80]",
            above
              ? "bottom-16 left-1/2 -translate-x-1/2"
              : "top-16 right-3",
          )}
        >
          {panel}
        </div>
      )}
    </>
  );
}

export interface GameFrameProps {
  /** Name of the game, for screen readers. */
  title: string;
  players: FramePlayer[];
  freeSeats?: number;
  /** The size of the table, empty seats included. */
  seats?: number;
  actions: FrameAction[];
  /** The pot of a paid match. */
  pot?: ReactNode;
  announcement?: ReactNode;
  /** `TurnMessage`, `BigButton` or the choices of the turn. */
  bottom?: ReactNode;
  /** Microphone and chat, online. */
  bar?: ReactNode;
  /** Side panels; under the board on phones. */
  left?: ReactNode;
  right?: ReactNode;
  onQuit: () => void;
  children: ReactNode;
}

/** Another frame around a game: draughts has its own. */
export type FrameComponent = ComponentType<GameFrameProps>;

/**
 * The one screen around every game, local or online. The scene fills the
 * window; the zones are laid out above it and never on top of each other. What
 * they leave free is measured, so that the scene keeps its board there (see
 * `FrameCamera` and `useFreeArea`).
 */
export function GameFrame({
  title,
  players,
  freeSeats,
  actions,
  pot,
  announcement,
  bottom,
  bar,
  left,
  right,
  onQuit,
  children,
}: GameFrameProps) {
  const [area, setArea] = useState<FreeArea | null>(null);

  const measure = useCallback((free: HTMLDivElement | null) => {
    const frame = free?.closest("main");
    if (!free || !frame) return;

    const observer = new ResizeObserver(() => {
      const outer = frame.getBoundingClientRect();
      const inner = free.getBoundingClientRect();
      const next: FreeArea = {
        left: inner.left - outer.left,
        top: inner.top - outer.top,
        width: inner.width,
        height: inner.height,
        frameWidth: outer.width,
        frameHeight: outer.height,
      };
      setArea((old) =>
        old && Object.entries(next).every(([k, v]) => old[k as keyof FreeArea] === v)
          ? old
          : next,
      );
    });
    observer.observe(free);
    observer.observe(frame);
    return () => observer.disconnect();
  }, []);

  return (
    <main
      lang="fr"
      className={cn(
        ARCADE_FONTS,
        "fixed inset-0 isolate overflow-hidden overscroll-none bg-[#1f1250] text-white",
      )}
      ref={keepDoubleClicks}
    >
      <h1 className="sr-only">{title}</h1>

      <FreeAreaContext value={area}>
        <div className="absolute inset-0">{children}</div>
      </FreeAreaContext>

      <div className="pointer-events-none absolute inset-0 z-10 flex flex-col gap-2 p-2 pt-[max(0.5rem,env(safe-area-inset-top))] pb-[max(0.5rem,env(safe-area-inset-bottom))] md:p-3">
        <header className="flex flex-wrap items-start justify-between gap-2">
          <button
            type="button"
            onClick={onQuit}
            className={cn(
              ROUND,
              "pointer-events-auto md:flex md:w-auto md:items-center md:gap-2 md:px-3.5 md:font-bold",
            )}
          >
            <LogOut aria-hidden strokeWidth={2.4} className="size-5 -scale-x-100" />
            <span className="max-md:sr-only">Quitter</span>
          </button>
          <div className="order-last w-full min-w-0 md:order-none md:w-auto md:flex-1">
            <PlayerLabels players={players} freeSeats={freeSeats} />
          </div>
          <div className="pointer-events-auto flex gap-1 md:gap-1.5">
            {actions.map((action) => (
              <ActionButton key={action.label} action={action} />
            ))}
          </div>
        </header>

        <div
          role="status"
          className="flex min-h-9 flex-col items-center justify-center gap-2 text-center"
        >
          {pot}
          {announcement}
        </div>

        <div className="flex min-h-0 flex-1 gap-2 max-md:flex-col">
          {left}
          <div ref={measure} className="min-h-0 min-w-0 flex-1" />
          {right}
        </div>

        <footer className="flex flex-col items-center gap-2">
          <div className="flex min-h-[60px] w-full flex-col items-center justify-center text-center">
            {bottom}
          </div>
          {bar}
        </footer>
      </div>
    </main>
  );
}

/** A choice inside the panel of a `FrameAction`. */
export function PanelButton({
  children,
  pressed,
  wide,
  onClick,
}: {
  children: ReactNode;
  pressed?: boolean;
  wide?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      className={cn(
        "min-h-11 cursor-pointer rounded-xl border-2 border-[#d8d2e6] bg-white px-2 font-semibold outline-[#5b3fd0] hover:border-[#a79fc9] focus-visible:outline-3 focus-visible:outline-offset-2 aria-pressed:border-[#b87c00] aria-pressed:bg-[#ffd54a]",
        wide && "col-span-2",
      )}
    >
      {children}
    </button>
  );
}

/** One line of the announcement zone. */
export function Announcement({ children }: { children: ReactNode }) {
  return (
    <p className="rounded-full bg-[#14102b]/85 px-4 py-1.5 text-[15px] font-semibold text-white">
      {children}
    </p>
  );
}

export function TurnMessage({
  children,
  hint,
}: {
  children: ReactNode;
  /** Keyboard help, hidden where there is no mouse. */
  hint?: string;
}) {
  return (
    <div className="rounded-2xl bg-[#14102b]/85 px-5 py-2">
      <p className="font-(family-name:--font-lilita) text-[22px] leading-tight">
        {children}
      </p>
      {hint && (
        <p className="hidden text-[13px] text-white/80 [@media(hover:hover)]:block">
          {hint}
        </p>
      )}
    </div>
  );
}

/** A second choice next to a `BigButton` or a `TurnMessage`. */
export function SmallButton({
  children,
  disabled,
  onClick,
}: {
  children: ReactNode;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={(event) => {
        giveKeysBack(event);
        onClick();
      }}
      className={cn(
        "pointer-events-auto min-h-11 shrink-0 cursor-pointer rounded-2xl bg-white px-4 font-semibold text-[#14102b] shadow-[0_3px_10px_#14102b66] transition-colors hover:bg-[#ffeeb0] disabled:cursor-default disabled:opacity-60 motion-reduce:transition-none",
        FOCUS,
      )}
    >
      {children}
    </button>
  );
}

/** A white panel at the side of the board; under it on phones. */
export function SidePanel({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  return (
    <section
      aria-label={title}
      className="pointer-events-auto flex min-h-0 flex-col overflow-hidden rounded-2xl bg-[#fffdf7] text-[#14102b] shadow-[0_18px_44px_#14102b80] max-md:order-last max-md:h-[45%] md:w-[300px]"
    >
      <header className="flex items-center justify-between pl-4">
        <h2 className="font-(family-name:--font-lilita) text-xl">{title}</h2>
        <button
          type="button"
          aria-label="Fermer"
          onClick={onClose}
          className="grid size-11 cursor-pointer place-items-center rounded-xl outline-[#5b3fd0] hover:bg-[#efeaf8] focus-visible:outline-3 focus-visible:-outline-offset-3"
        >
          <X aria-hidden strokeWidth={2.4} className="size-5" />
        </button>
      </header>
      {children}
    </section>
  );
}

export function BigButton({
  children,
  disabled,
  onClick,
}: {
  children: ReactNode;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={(event) => {
        giveKeysBack(event);
        onClick();
      }}
      className={cn(
        BUTTON,
        BUTTON_YELLOW,
        "pointer-events-auto mb-1.5 h-[54px] w-full max-w-[380px] cursor-pointer px-6 text-[24px] disabled:cursor-default disabled:opacity-60",
      )}
    >
      {children}
    </button>
  );
}
