import type { ReactNode } from "react";

import ArcadeShell from "@/components/arcade-shell";

export default function ProfileLayout({ children }: { children: ReactNode }) {
  return (
    <ArcadeShell>
      <div className="flex-1 px-3 pb-12 lg:px-10 lg:pt-[9px] lg:pb-10">
        <div className="mx-auto max-w-[1248px]">{children}</div>
      </div>
    </ArcadeShell>
  );
}
