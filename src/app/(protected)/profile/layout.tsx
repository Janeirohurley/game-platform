import type { ReactNode } from "react";

import Navbar from "@/components/navbar";

/** The frame the profile had before the points page got its own. */
export default function ProfileLayout({ children }: { children: ReactNode }) {
  return (
    <div className="gaming dark min-h-screen">
      <div className="border-b border-white/[0.06]">
        <Navbar />
      </div>
      <main className="mx-auto w-full max-w-[1400px] px-4 pb-16 pt-4 sm:px-6 lg:px-8">
        {children}
      </main>
    </div>
  );
}
