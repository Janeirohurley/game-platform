"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";

import { cn } from "cn";
import { BUTTON_MAUVE, TALL } from "./ui";

export function RefreshButton() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      onClick={() => startTransition(() => router.refresh())}
      className={cn(BUTTON_MAUVE, TALL, "lg:mt-1 lg:min-w-[116px]")}
    >
      {pending ? "Un instant…" : "Actualiser"}
    </button>
  );
}
