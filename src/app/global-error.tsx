"use client";

import { useEffect } from "react";
import Image from "next/image";

import ArcadeShell from "@/components/arcade-shell";
import { Crash } from "@/components/errors/crash";
import "./globals.css";

/** The layout itself broke: this one stands alone and asks nothing of the server. */
export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => console.error(error), [error]);
  return (
    <html lang="fr" className="h-full antialiased">
      <body>
        <title>Game Arena</title>
        <ArcadeShell
          header={
            <header className="flex h-16 items-center gap-2 px-4 font-(family-name:--font-lilita) text-xl lg:h-[88px] lg:px-16 lg:text-2xl">
              <Image src="/home/dice.svg" alt="" width={34} height={36} className="w-[34px]" unoptimized />
              Game Arena
            </header>
          }
        >
          <Crash onRetry={() => retry()} />
        </ArcadeShell>
      </body>
    </html>
  );
}
