"use client";

import { useEffect, useRef, useTransition, type ComponentProps } from "react";
import { useRouter } from "next/navigation";

import { hrefWith } from "@/lib/admin/url-params";

/** Fields kept in the address: the page follows them, a moment after the last key. */
export function LiveForm({
  path,
  params,
  ...form
}: { path: string; /** What the other fields of the page say. */ params: Record<string, string> } & Omit<ComponentProps<"form">, "action">) {
  const router = useRouter();
  const timer = useRef<number>(undefined);
  const [pending, start] = useTransition();
  useEffect(() => () => window.clearTimeout(timer.current), []);

  function follow(element: HTMLFormElement, wait: number) {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      const fields = Object.fromEntries([...new FormData(element)].map(([name, value]) => [name, String(value).trim()]));
      start(() => router.replace(hrefWith(path, { ...params, ...fields }), { scroll: false }));
    }, wait);
  }

  return (
    <form
      {...form}
      aria-busy={pending}
      onInput={(event) => follow(event.currentTarget, (event.target as HTMLInputElement).type === "search" ? 300 : 0)}
      onSubmit={(event) => {
        event.preventDefault();
        follow(event.currentTarget, 0);
      }}
    />
  );
}
