"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/** Reads the page again every minute: it knows when to send the visitor back. */
export function AskAgain() {
  const router = useRouter();
  useEffect(() => {
    const timer = setInterval(() => router.refresh(), 60_000);
    return () => clearInterval(timer);
  }, [router]);
  return null;
}
