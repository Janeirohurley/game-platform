import type { ReactNode } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";

import Navbar from "@/components/navbar";
import { auth } from "@/lib/auth";

export default async function ProtectedLayout({
  children,
}: {
  children: ReactNode;
}) {
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  if (!session) {
    redirect("/sign-in");
  }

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
