"use client";

import { createContext, useContext, type ComponentProps } from "react";

export type WindowName =
  | "actions" | "points" | "freeze" | "unfreeze" | "logout" | "disable" | "enable" | "role" | "leave" | "stay"
  | "exclude" | "lift" | "erase" | "wd" | "note" | "export" | "mv" | "match" | "rel";

export type OpenWindow = (name: WindowName, arg?: string) => void;
export const WindowsContext = createContext<OpenWindow>(() => {});

/** Opens one of the windows of the file. */
export function OpenButton({ name, arg, ...button }: { name: WindowName; arg?: string } & Omit<ComponentProps<"button">, "name">) {
  const open = useContext(WindowsContext);
  return <button type="button" aria-haspopup="dialog" onClick={() => open(name, arg)} {...button} />;
}
