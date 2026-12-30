"use client";

import { useState } from "react";

import { LINK_CARD } from "@/components/profile/profile-shared";
import { cn } from "cn";
import { ReportCard, type ReportTarget } from "./report-card";

/** On the profile of another player. */
export function ReportButton({ player }: { player: ReportTarget }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={cn(LINK_CARD, "mt-1 -mb-3 block min-h-11 text-[14.5px] lg:ml-0.5 lg:text-base")}
      >
        Signaler ce joueur
      </button>
      {open && <ReportCard players={[player]} onClose={() => setOpen(false)} />}
    </>
  );
}
