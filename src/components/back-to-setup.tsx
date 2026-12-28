"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/** A local game without choices nor save: they are made on the setup page. */
export function BackToSetup({ slug }: { slug: string }) {
  const router = useRouter();

  useEffect(() => router.replace(`/games/${slug}/prepare`), [router, slug]);

  return (
    <p role="status" className="p-6 text-center text-sm text-white/70">
      Préparation de la partie…
    </p>
  );
}
