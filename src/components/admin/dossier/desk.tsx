"use client";

import { useEffect, useState, type ComponentType, type ReactNode } from "react";

import s from "./dossier.module.css";
import { DeskContext, type FileInfo } from "./window-parts";
import {
  ActionsWindow, DisableWindow, EnableWindow, EraseWindow, ExcludeWindow, FreezeWindow, LeaveWindow, LiftWindow, LogoutWindow,
  NoteWindow, PointsWindow, RoleWindow, StayWindow, UnfreezeWindow, WithdrawalWindow,
} from "./windows-act";
import { WindowsContext, type WindowName } from "./windows-context";
import { ExportWindow, MatchWindow, MovementWindow, RelationWindow } from "./windows-read";

const WINDOWS: Record<WindowName, ComponentType<{ id: string }>> = {
  actions: ActionsWindow,
  points: PointsWindow,
  freeze: FreezeWindow,
  unfreeze: UnfreezeWindow,
  logout: LogoutWindow,
  disable: DisableWindow,
  enable: EnableWindow,
  role: RoleWindow,
  leave: LeaveWindow,
  stay: StayWindow,
  exclude: ExcludeWindow,
  lift: LiftWindow,
  erase: EraseWindow,
  wd: WithdrawalWindow,
  note: NoteWindow,
  export: ExportWindow,
  mv: MovementWindow,
  match: MatchWindow,
  rel: RelationWindow,
};

/** Holds the window which is open, and the last message. */
export function Desk({ file, children }: { file: FileInfo; children: ReactNode }) {
  const [shown, setShown] = useState<{ name: WindowName; arg: string } | null>(null);
  const [message, setMessage] = useState<{ text: string } | null>(null);
  useEffect(() => {
    if (!message) return;
    const timer = window.setTimeout(() => setMessage(null), 3600);
    return () => window.clearTimeout(timer);
  }, [message]);
  const Shown = shown && WINDOWS[shown.name];

  return (
    <WindowsContext
      value={(name, arg = "") => {
        setMessage(null);
        setShown({ name, arg });
      }}
    >
      <DeskContext value={{ file, close: () => setShown(null), tell: (text) => setMessage({ text }) }}>
        {children}
        {Shown && <Shown key={`${shown.name}:${shown.arg}`} id={shown.arg} />}
        <div role="status">{message && <p className={s.toast}>{message.text}</p>}</div>
      </DeskContext>
    </WindowsContext>
  );
}
