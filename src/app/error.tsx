"use client";

import { useEffect } from "react";

import ArcadeShell from "@/components/arcade-shell";
import { Crash } from "@/components/errors/crash";

/** Any page that breaks, except the leaderboard, which has its own words. */
export default function PageError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => console.error(error), [error]);
  return (
    <ArcadeShell>
      <Crash onRetry={() => retry()} />
    </ArcadeShell>
  );
}
