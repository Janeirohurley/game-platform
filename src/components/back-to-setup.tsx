"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

import { GameLoading } from "@/components/game-frame/game-loading";

/** A local game without choices nor save: they are made on the setup page. */
export function BackToSetup({ slug }: { slug: string }) {
  const router = useRouter();

  useEffect(() => router.replace(`/games/${slug}/prepare`), [router, slug]);

  return <GameLoading />;
}
