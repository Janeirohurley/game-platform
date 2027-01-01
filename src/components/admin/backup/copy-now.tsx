"use client";

import { copyNowAction } from "@/lib/backup/actions";
import { cn } from "cn";
import { AdminIcon } from "../icons";
import { useAdminAction } from "../modal";
import { BUTTON_YELLOW, TALL } from "../ui";

export function CopyNow() {
  const { pending, run } = useAdminAction();
  return (
    <button type="button" disabled={pending} onClick={() => void run(copyNowAction)} className={cn(BUTTON_YELLOW, TALL, "max-lg:w-full lg:mt-1")}>
      <AdminIcon name="add" />
      {pending ? "On copie…" : "Faire une copie"}
    </button>
  );
}
